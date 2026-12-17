use serde_json::json;

use super::*;
use crate::test_support::TempDir;

const PNG: &[u8] = b"\x89PNG\r\n\x1a\nrest";

fn statement(sql: &str) -> Statement {
    Statement {
        sql: sql.into(),
        params: vec![],
    }
}

fn plan(statements: &[&str]) -> Plan {
    Plan {
        statements: statements.iter().map(|sql| statement(sql)).collect(),
        files: statement("SELECT file FROM media ORDER BY file"),
    }
}

/// A campaign `c` with two media, one of which lost its file, and a file nothing names.
fn setup(name: &str) -> (TempDir, Paths) {
    let root = TempDir::new(name);
    let paths = Paths::new(root.path().join("config"), root.path().join("data"));
    let database = paths.database(Some("c")).unwrap();
    database::batch(
        &database,
        &[
            statement("CREATE TABLE media (file TEXT)"),
            statement("CREATE TABLE trash (label TEXT)"),
            statement("INSERT INTO media VALUES ('a.png'), ('gone.png')"),
            statement("INSERT INTO trash VALUES ('a secret long deleted')"),
        ],
    )
    .unwrap();
    let media = paths.campaign_folder("c").unwrap().join("media");
    fs::create_dir_all(&media).unwrap();
    fs::write(media.join("a.png"), PNG).unwrap();
    fs::write(media.join("trashed.png"), PNG).unwrap();
    (root, paths)
}

fn values(paths: &Paths, campaign: &str, sql: &str) -> Vec<String> {
    database::query(&paths.database(Some(campaign)).unwrap(), &statement(sql))
        .unwrap()
        .iter()
        .map(|row| row.values().next().unwrap().as_str().unwrap().to_owned())
        .collect()
}

fn staging_is_empty(paths: &Paths) -> bool {
    let staging = paths.data_dir().unwrap().join(".staging");
    fs::read_dir(staging).map_or(true, |mut entries| entries.next().is_none())
}

#[test]
fn a_copy_is_shaped_by_the_plan_and_leaves_the_source_alone() {
    let (_root, paths) = setup("archive-copy");
    let missing = duplicate(&paths, "c", "d", &plan(&["DELETE FROM trash"])).unwrap();
    assert_eq!(missing, 1);
    assert_eq!(paths.campaign_ids().unwrap(), ["c", "d"]);
    assert!(values(&paths, "d", "SELECT label FROM trash").is_empty());
    assert_eq!(values(&paths, "c", "SELECT label FROM trash").len(), 1);
    let media = paths.campaign_folder("d").unwrap().join("media");
    assert_eq!(fs::read(media.join("a.png")).unwrap(), PNG);
    assert!(!media.join("trashed.png").exists());
    assert!(staging_is_empty(&paths));
}

#[test]
fn a_copy_never_replaces_a_campaign_or_creates_its_source() {
    let (root, paths) = setup("archive-refused");
    assert!(duplicate(&paths, "c", "c", &plan(&[])).is_err());
    assert!(duplicate(&paths, "gone", "d", &plan(&[])).is_err());
    assert!(duplicate(&paths, "c", "../d", &plan(&[])).is_err());
    // A statement that fails leaves no campaign behind.
    assert!(duplicate(&paths, "c", "d", &plan(&["DELETE FROM nothing"])).is_err());
    assert_eq!(paths.campaign_ids().unwrap(), ["c"]);
    assert!(!root.path().join("data/campaigns/gone").exists());
    assert!(staging_is_empty(&paths));
}

#[test]
fn a_campaign_comes_back_from_its_zip() {
    let (root, paths) = setup("archive-round-trip");
    let file = root.path().join("c.zip");
    fs::write(&file, b"an older export").unwrap();
    let missing = export(
        &paths,
        "c",
        &plan(&["DELETE FROM trash"]),
        "Name",
        "2026-12-16",
        &file,
    )
    .unwrap();
    assert_eq!(missing, 1);
    assert!(!root.path().join("c.zip.part").exists());

    let mut zip = ZipArchive::new(File::open(&file).unwrap()).unwrap();
    let names: Vec<String> = (0..zip.len())
        .map(|index| zip.by_index(index).unwrap().name().unwrap().into_owned())
        .collect();
    assert_eq!(names, ["manifest.json", "campaign.sqlite", "media/a.png"]);
    let mut database = Vec::new();
    zip.by_name(DATABASE)
        .unwrap()
        .read_to_end(&mut database)
        .unwrap();
    assert!(!database.windows(8).any(|part| part == b"a secret"));

    import(&paths, &file, "e").unwrap();
    assert_eq!(paths.campaign_ids().unwrap(), ["c", "e"]);
    assert_eq!(
        values(&paths, "e", "SELECT file FROM media ORDER BY file"),
        ["a.png", "gone.png"]
    );
    assert_eq!(
        fs::read(paths.media_file("e", "a.png").unwrap()).unwrap(),
        PNG
    );
    assert!(import(&paths, &file, "e").is_err());
    assert!(staging_is_empty(&paths));
}

/// The index of the journal (ADR-042) is left out by the plan: with it, an import is refused.
#[test]
fn an_archive_is_accepted_once_the_search_index_is_left_out() {
    let (root, paths) = setup("archive-search-index");
    database::batch(
        &paths.database(Some("c")).unwrap(),
        &[
            statement("CREATE TABLE journal (body TEXT)"),
            statement("CREATE VIRTUAL TABLE journal_search USING fts5(body, content = 'journal')"),
            statement(
                "CREATE TRIGGER journal_search_insert AFTER INSERT ON journal BEGIN
                   INSERT INTO journal_search (rowid, body) VALUES (new.rowid, new.body);
                 END",
            ),
            statement("INSERT INTO journal VALUES ('a night')"),
        ],
    )
    .unwrap();
    let file = root.path().join("c.zip");

    export(&paths, "c", &plan(&[]), "", "", &file).unwrap();
    assert!(import(&paths, &file, "d").is_err());

    let drop = [
        "DROP TRIGGER IF EXISTS journal_search_insert",
        "DROP TABLE IF EXISTS journal_search",
    ];
    export(&paths, "c", &plan(&drop), "", "", &file).unwrap();
    import(&paths, &file, "d").unwrap();
    assert_eq!(values(&paths, "d", "SELECT body FROM journal"), ["a night"]);
}

#[test]
fn a_failed_export_leaves_the_file_as_it_was() {
    let (root, paths) = setup("archive-export-failed");
    let file = root.path().join("c.zip");
    fs::write(&file, b"an older export").unwrap();
    assert!(export(&paths, "c", &plan(&["nonsense"]), "", "", &file).is_err());
    assert_eq!(fs::read(&file).unwrap(), b"an older export");
    assert!(staging_is_empty(&paths));
}

/// A zip of the given entries, as anyone could make it.
fn zip_of(root: &TempDir, entries: &[(&str, &[u8])]) -> PathBuf {
    let path = root.path().join("made.zip");
    let mut zip = ZipWriter::new(File::create(&path).unwrap());
    for (name, mut content) in entries.iter().copied() {
        add_entry(&mut zip, name, CompressionMethod::Deflated, &mut content).unwrap();
    }
    zip.finish().unwrap();
    path
}

/// The entries of a zip, and why it is refused.
type Trial<'a> = (&'a [(&'a str, &'a [u8])], &'a str);

#[test]
fn refuses_what_is_not_a_sound_archive() {
    let (root, paths) = setup("archive-hostile");
    let manifest = serde_json::to_vec(&json!({ "format": FORMAT, "version": 1 })).unwrap();
    let newer = serde_json::to_vec(&json!({ "format": FORMAT, "version": 2 })).unwrap();
    let database = fs::read(paths.database(Some("c")).unwrap()).unwrap();
    let ok = (MANIFEST, manifest.as_slice());
    let db = (DATABASE, database.as_slice());
    let trials: [Trial; 11] = [
        (&[db], NOT_ARCHIVE),
        (&[ok], NOT_ARCHIVE),
        (&[(MANIFEST, b"{}".as_slice()), db], NOT_ARCHIVE),
        (&[(MANIFEST, newer.as_slice()), db], TOO_NEW),
        (&[ok, (DATABASE, b"not a database".as_slice())], NOT_ARCHIVE),
        (&[ok, db, ("../escaped.png", PNG)], NOT_ARCHIVE),
        (&[ok, db, ("media/../../escaped.png", PNG)], NOT_ARCHIVE),
        (&[ok, db, ("/tmp/escaped.png", PNG)], NOT_ARCHIVE),
        (
            &[ok, db, ("media/a.png", b"not an image".as_slice())],
            NOT_ARCHIVE,
        ),
        (&[ok, db, ("media/a.jpg", PNG)], NOT_ARCHIVE),
        (&[ok, db, ("extra.txt", b"x".as_slice())], NOT_ARCHIVE),
    ];
    for (entries, reason) in trials {
        let names: Vec<_> = entries.iter().map(|(name, _)| *name).collect();
        let file = zip_of(&root, entries);
        assert_eq!(import(&paths, &file, "n").unwrap_err(), reason, "{names:?}");
        assert_eq!(paths.campaign_ids().unwrap(), ["c"], "{names:?}");
        assert!(staging_is_empty(&paths), "{names:?}");
    }
    assert!(!root.path().join("data/escaped.png").exists());
    assert!(!root.path().join("data/.staging/escaped.png").exists());

    let garbage = root.path().join("garbage.zip");
    fs::write(&garbage, b"PK but not really").unwrap();
    assert_eq!(import(&paths, &garbage, "n").unwrap_err(), NOT_ARCHIVE);
}

#[test]
fn an_entry_larger_than_its_limit_is_refused() {
    let root = TempDir::new("archive-limit");
    let target = root.path().join("out");
    assert_eq!(extract(&mut [0u8; 8].as_slice(), &target, 8).unwrap(), 8);
    assert_eq!(
        extract(&mut [0u8; 9].as_slice(), &target, 8).unwrap_err(),
        TOO_LARGE
    );
}
