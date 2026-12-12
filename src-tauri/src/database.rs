//! SQL bridge to one campaign database. Schema and migrations live in the frontend; this side
//! guarantees that statements cannot reach any other file and that batches are atomic.

use std::fs;
use std::path::Path;
use std::time::Duration;

use rusqlite::backup::Progress;
use rusqlite::limits::Limit;
use rusqlite::types::{Value as Sql, ValueRef};
use rusqlite::{params_from_iter, Connection, TransactionBehavior};
use serde::Deserialize;
use serde_json::{Map, Value as Json};

#[derive(Deserialize)]
pub struct Statement {
    pub sql: String,
    #[serde(default)]
    pub params: Vec<Json>,
}

pub type Row = Map<String, Json>;

fn text(error: rusqlite::Error) -> String {
    error.to_string()
}

/// Opens (creating it if needed) a database. The default rollback journal is kept on purpose:
/// WAL side files do not travel well through folder synchronisation.
fn open(file: &Path) -> Result<Connection, String> {
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)
            .map_err(|error| format!("cannot create {}: {error}", folder.display()))?;
    }
    let connection = Connection::open(file).map_err(text)?;
    // No ATTACH (nor VACUUM INTO): the SQL comes from the webview.
    connection
        .set_limit(Limit::SQLITE_LIMIT_ATTACHED, 0)
        .map_err(text)?;
    connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(text)?;
    connection
        .pragma_update(None, "foreign_keys", true)
        .map_err(text)?;
    Ok(connection)
}

fn bind(params: &[Json]) -> Result<Vec<Sql>, String> {
    params
        .iter()
        .map(|value| match value {
            Json::Null => Ok(Sql::Null),
            Json::Bool(flag) => Ok(Sql::Integer(i64::from(*flag))),
            Json::Number(number) => number
                .as_i64()
                .map(Sql::Integer)
                .or_else(|| number.as_f64().map(Sql::Real))
                .ok_or_else(|| format!("unsupported number: {number}")),
            Json::String(string) => Ok(Sql::Text(string.clone())),
            _ => Err("parameters must be scalar values".into()),
        })
        .collect()
}

/// Runs one read-only statement.
pub fn query(file: &Path, statement: &Statement) -> Result<Vec<Row>, String> {
    let connection = open(file)?;
    let mut prepared = connection.prepare(&statement.sql).map_err(text)?;
    if !prepared.readonly() {
        return Err("query() only reads; use batch() to write".into());
    }
    let columns: Vec<String> = prepared.column_names().map(String::from).collect();
    let mut rows = prepared
        .query(params_from_iter(bind(&statement.params)?))
        .map_err(text)?;
    let mut result = Vec::new();
    while let Some(row) = rows.next().map_err(text)? {
        let mut record = Row::new();
        for (index, column) in columns.iter().enumerate() {
            let value = match row.get_ref(index).map_err(text)? {
                ValueRef::Null => Json::Null,
                ValueRef::Integer(integer) => integer.into(),
                ValueRef::Real(real) => real.into(),
                ValueRef::Text(bytes) => String::from_utf8_lossy(bytes).into_owned().into(),
                ValueRef::Blob(_) => return Err(format!("binary column: {column}")),
            };
            record.insert(column.clone(), value);
        }
        result.push(record);
    }
    Ok(result)
}

/// Runs statements in one transaction: all of them apply, or none.
pub fn batch(file: &Path, statements: &[Statement]) -> Result<(), String> {
    let mut connection = open(file)?;
    let transaction = connection
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(text)?;
    for statement in statements {
        transaction
            .prepare(&statement.sql)
            .map_err(text)?
            .execute(params_from_iter(bind(&statement.params)?))
            .map_err(text)?;
    }
    transaction.commit().map_err(text)
}

/// Consistent copy next to the database, taken before migrating away from `version`.
pub fn backup(file: &Path, version: u32) -> Result<(), String> {
    let copy = file.with_extension(format!("v{version}.bak"));
    open(file)?
        .backup("main", copy, None::<fn(Progress)>)
        .map_err(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TempDir;
    use serde_json::json;

    fn statement(sql: &str, params: Vec<Json>) -> Statement {
        Statement {
            sql: sql.into(),
            params,
        }
    }

    fn database(root: &TempDir) -> std::path::PathBuf {
        let file = root.path().join("campaigns").join("a").join("db.sqlite");
        batch(
            &file,
            &[statement(
                "CREATE TABLE t (name TEXT UNIQUE, n INTEGER, x REAL)",
                vec![],
            )],
        )
        .unwrap();
        file
    }

    fn count(file: &Path) -> Json {
        query(file, &statement("SELECT COUNT(*) AS c FROM t", vec![])).unwrap()[0]["c"].clone()
    }

    #[test]
    fn writes_and_reads_values() {
        let root = TempDir::new("db-values");
        let file = database(&root);
        let insert = statement(
            "INSERT INTO t VALUES (?, ?, ?)",
            vec![json!("é"), json!(true), json!(1.5)],
        );
        batch(&file, &[insert]).unwrap();
        let rows = query(&file, &statement("SELECT * FROM t", vec![])).unwrap();
        assert_eq!(
            Json::Object(rows[0].clone()),
            json!({ "name": "é", "n": 1, "x": 1.5 })
        );
    }

    #[test]
    fn a_failing_batch_leaves_nothing_behind() {
        let root = TempDir::new("db-atomic");
        let file = database(&root);
        let insert = || statement("INSERT INTO t (name) VALUES (?)", vec![json!("same")]);
        assert!(batch(&file, &[insert(), insert()]).is_err());
        assert_eq!(count(&file), json!(0));
    }

    #[test]
    fn query_refuses_to_write() {
        let root = TempDir::new("db-readonly");
        let file = database(&root);
        assert!(query(&file, &statement("DELETE FROM t", vec![])).is_err());
        assert!(query(&file, &statement("PRAGMA user_version", vec![])).is_ok());
    }

    #[test]
    fn sql_cannot_create_or_open_another_file() {
        let root = TempDir::new("db-attach");
        let file = database(&root);
        let other = root.path().join("other.sqlite");
        for sql in ["ATTACH DATABASE ? AS other", "VACUUM INTO ?"] {
            let escape = statement(sql, vec![json!(other.to_str().unwrap())]);
            assert!(
                batch(&file, std::slice::from_ref(&escape)).is_err(),
                "{sql}"
            );
            assert!(query(&file, &escape).is_err(), "{sql}");
        }
        assert!(!other.exists());
    }

    #[test]
    fn backup_copies_the_data() {
        let root = TempDir::new("db-backup");
        let file = database(&root);
        batch(&file, &[statement("INSERT INTO t (n) VALUES (7)", vec![])]).unwrap();
        backup(&file, 1).unwrap();
        assert_eq!(count(&file.with_extension("v1.bak")), json!(1));
    }
}
