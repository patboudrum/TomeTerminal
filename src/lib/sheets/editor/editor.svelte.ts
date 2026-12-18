/* eslint-disable svelte/prefer-svelte-reactivity -- the sets and maps are values held in `$state.raw` and replaced, never changed in place */
/**
 * One session of the template editor: the document being edited, what is selected, the drag in
 * progress and the steps that can be undone. The geometry is in `geometry`, `snap` and `drag`,
 * the changes to the document in `doc`: this holds the state the screen reads and wires them.
 */
import { importFields, type ImportReport } from '../acroform/import';
import type { FormField } from '../acroform/read';
import type { PageSize, Rect, Zone, ZoneKind } from '../template/types';
import {
  addVariable,
  addZone,
  calculatedVariable,
  isFree,
  linkNewVariable,
  linkVariable,
  newZone,
  nudgeZones,
  patchVariable,
  patchZone,
  pasteZones,
  removeVariable,
  removeZones,
  setFormula,
  setKind,
  setMax,
  setRoll,
  setRects,
  setStep,
  toggleLock,
  variableFor,
  type EditorDoc,
  type VariablePatch,
  type ZonePatch
} from './doc';
import { previewDrag, type Drag, type Preview } from './drag';
import { clampRect, type Handle, type Point } from './geometry';
import { createSnapshots } from './history';
import { linesOf } from './snap';

export interface EditorDeps {
  newId(): string;
  /** Writes the document in the library; says whether it went through. */
  save(doc: EditorDoc): Promise<boolean>;
  /** The form fields of the PDF being edited. */
  fields(): Promise<readonly FormField[]>;
}

export interface DragOptions {
  /** Held off for this move only (the player holds a key). */
  readonly magnet: boolean;
  /** Reach of the magnetism, in points: a few pixels on screen, so it depends on the zoom. */
  readonly threshold: number;
}

export type SaveStatus = 'idle' | 'saving' | 'failed';

/** How the last import of form fields went: `none` when the PDF has no form. */
export type ImportOutcome =
  | { readonly status: 'none' }
  | { readonly status: 'failed' }
  | { readonly status: 'done'; readonly report: ImportReport };

export function createEditor(initial: EditorDoc, pages: readonly PageSize[], deps: EditorDeps) {
  const history = createSnapshots(initial);
  let doc = $state.raw(initial);
  let dirty = $state(false);
  let selection = $state.raw<ReadonlySet<string>>(new Set());
  let preview = $state.raw<Preview | undefined>();
  let drag = $state.raw<Drag | undefined>();
  let kind = $state<ZoneKind>('text');
  let magnet = $state(true);
  let clipboard = $state.raw<readonly Zone[]>([]);
  let status = $state<SaveStatus>('idle');
  let saving: Promise<boolean> | undefined;
  let importing = $state(false);
  let outcome = $state.raw<ImportOutcome | undefined>();

  /** Rereads the history after a change; the selection keeps only what still exists. */
  function sync(): void {
    doc = history.current;
    dirty = history.dirty;
    const kept = [...selection].filter((id) => doc.zones.some((zone) => zone.id === id));
    if (kept.length !== selection.size) selection = new Set(kept);
  }

  function change(next: EditorDoc, key?: string): void {
    history.commit(next, key);
    sync();
  }

  const zoneOf = (id: string) => doc.zones.find((zone) => zone.id === id);
  const selected = (): Zone[] => doc.zones.filter((zone) => selection.has(zone.id));

  function cancelDrag(): void {
    drag = undefined;
    preview = undefined;
  }

  return {
    get doc() {
      return doc;
    },
    get dirty() {
      return dirty;
    },
    get selection() {
      return selection;
    },
    get preview() {
      return preview;
    },
    get dragging() {
      return drag !== undefined;
    },
    /** The page a drag is on: the guides are drawn there only. */
    get dragPage() {
      return drag?.page;
    },
    get kind() {
      return kind;
    },
    set kind(next: ZoneKind) {
      kind = next;
    },
    get magnet() {
      return magnet;
    },
    set magnet(on: boolean) {
      magnet = on;
    },
    get canUndo() {
      void doc;
      return history.canUndo;
    },
    get canRedo() {
      void doc;
      return history.canRedo;
    },
    get canPaste() {
      return clipboard.length > 0;
    },
    get status() {
      return status;
    },
    get importing() {
      return importing;
    },
    get outcome() {
      return outcome;
    },
    pages,

    // -- Selection -------------------------------------------------------------------------

    /**
     * A press on a zone. With `additive`, it joins the selection or leaves it (a selection stays
     * on one page: from another page, the zone starts a new one); without, it is selected unless
     * it is part of a selection already, which a drag then moves as a whole.
     */
    press(id: string, additive: boolean): void {
      const zone = zoneOf(id);
      if (!zone) return;
      if (additive) {
        const next = new Set(
          selected()
            .filter((other) => other.page === zone.page)
            .map((other) => other.id)
        );
        if (!next.delete(id)) next.add(id);
        selection = next;
      } else if (!selection.has(id)) {
        selection = new Set([id]);
      }
    },
    clearSelection(): void {
      if (selection.size > 0) selection = new Set();
    },
    selectPage(page: number): void {
      selection = new Set(doc.zones.filter((zone) => zone.page === page).map((zone) => zone.id));
    },

    // -- Drags -----------------------------------------------------------------------------

    beginDraw(page: number, from: Point): void {
      selection = new Set();
      drag = { type: 'draw', page, from };
      preview = undefined;
    },
    /** Holds the zone and the free ones selected with it; a locked zone is not moved. */
    beginMove(id: string): void {
      const zone = zoneOf(id);
      if (!zone || !isFree(zone)) return;
      const group = selected().filter((other) => other.page === zone.page && isFree(other));
      drag = {
        type: 'move',
        page: zone.page,
        origin: new Map(group.map((other) => [other.id, other.rect]))
      };
      preview = undefined;
    },
    beginResize(id: string, handle: Handle): void {
      const zone = zoneOf(id);
      if (!zone || !isFree(zone)) return;
      drag = { type: 'resize', page: zone.page, id, handle, origin: zone.rect };
      preview = undefined;
    },
    /** The drag has gone `dx` and `dy` points from where it began. */
    dragBy(dx: number, dy: number, options: DragOptions): void {
      if (!drag) return;
      const current = drag;
      const held = new Set(current.type === 'move' ? current.origin.keys() : []);
      if (current.type === 'resize') held.add(current.id);
      const size = pages[current.page]!;
      const lines = options.magnet
        ? linesOf(
            size,
            doc.zones
              .filter((zone) => zone.page === current.page && !held.has(zone.id))
              .map((zone) => zone.rect)
          )
        : undefined;
      preview = previewDrag(current, dx, dy, {
        size,
        lines,
        threshold: options.threshold
      });
    },
    /** Makes the drag a step of the history; a click that moved nothing is no step. */
    endDrag(): void {
      const ended = drag;
      const shown = preview;
      cancelDrag();
      if (!ended || !shown) return;
      if (ended.type === 'draw') {
        if (!shown.drawn) return;
        const zone = newZone(deps.newId(), ended.page, shown.drawn, kind);
        change(addZone(doc, zone));
        selection = new Set([zone.id]);
        return;
      }
      change(setRects(doc, shown.rects));
    },
    cancelDrag,

    // -- Changes ---------------------------------------------------------------------------

    /** The arrow keys: the free zones selected, by points; one step for a run of them. */
    nudge(dx: number, dy: number): void {
      change(nudgeZones(doc, selection, dx, dy, pages), `nudge:${[...selection].join()}`);
    },
    remove(): void {
      change(removeZones(doc, selection));
    },
    toggleLock(): void {
      change(toggleLock(doc, selection));
    },
    /** The zone at a typed place and size, kept on its page; a locked zone stays where it is. */
    place(id: string, rect: Rect): void {
      const zone = zoneOf(id);
      if (!zone || !isFree(zone)) return;
      change(patchZone(doc, id, { rect: clampRect(rect, pages[zone.page]!) }));
    },
    patch(id: string, patch: ZonePatch): void {
      change(patchZone(doc, id, patch));
    },
    setKind(id: string, next: ZoneKind): void {
      change(setKind(doc, id, next));
    },
    link(id: string, variable: string | null): void {
      change(linkVariable(doc, id, variable));
    },
    /** A variable made for the zone, named after its label. */
    newVariable(id: string): void {
      const zone = zoneOf(id);
      // A roll holds no variable.
      if (!zone || zone.kind === 'roll') return;
      change(linkNewVariable(doc, id, variableFor(doc, zone, deps.newId())));
    },
    patchVariable(id: string, patch: VariablePatch): void {
      change(patchVariable(doc, id, patch));
    },
    removeVariable(id: string): void {
      change(removeVariable(doc, id));
    },
    /** A variable worked out by a formula; the label is what the player reads. */
    newCalculation(label: string): void {
      change(addVariable(doc, calculatedVariable(doc, deps.newId(), label, 'calcul')));
    },
    /** `null` types the variable again. Whether the formula is fit is `checkFormula`'s to say. */
    setFormula(id: string, formula: string | null): void {
      change(setFormula(doc, id, formula));
    },
    setStep(id: string, step: number | null): void {
      change(setStep(doc, id, step));
    },
    setMax(id: string, max: string | null): void {
      change(setMax(doc, id, max));
    },
    /** What a roll zone rolls; a notation that is wrong is not given (`checkZoneRoll`). */
    setRoll(id: string, roll: string): void {
      change(setRoll(doc, id, roll));
    },

    // -- Copies ----------------------------------------------------------------------------

    copy(): void {
      const chosen = selected();
      if (chosen.length > 0) clipboard = chosen;
    },
    /** The zones copied, put on a page (any page: this is how they get from one to another). */
    paste(page: number): void {
      const size = pages[page];
      if (clipboard.length === 0 || !size) return;
      const made = pasteZones(doc, clipboard, page, size, deps.newId);
      change(made.doc);
      selection = new Set(made.ids);
    },

    // -- Form fields -----------------------------------------------------------------------

    /**
     * Adds the form fields of the PDF as zones, with their variables, in one step of the history.
     * What the player did while the fields were being read is kept: the zones are added to the
     * document as it is when they arrive.
     */
    async importFields(): Promise<void> {
      if (importing) return;
      importing = true;
      outcome = undefined;
      try {
        const fields = await deps.fields();
        if (fields.length === 0) {
          outcome = { status: 'none' };
          return;
        }
        const made = importFields(doc, fields, pages, deps.newId);
        if (made.doc !== doc) {
          change(made.doc);
          selection = new Set(made.ids);
        }
        outcome = { status: 'done', report: made.report };
      } catch (error) {
        console.error(error);
        outcome = { status: 'failed' };
      } finally {
        importing = false;
      }
    },

    // -- History and saving ----------------------------------------------------------------

    undo(): void {
      cancelDrag();
      if (history.undo()) sync();
    },
    redo(): void {
      cancelDrag();
      if (history.redo()) sync();
    },
    /** Saves what is current; a save under way is waited for, not repeated. */
    save(): Promise<boolean> {
      if (saving) return saving;
      const written = doc;
      status = 'saving';
      saving = deps
        .save(written)
        .catch((error: unknown) => {
          console.error(error);
          return false;
        })
        .then((ok) => {
          if (ok) history.markSaved(written);
          status = ok ? 'idle' : 'failed';
          saving = undefined;
          sync();
          return ok;
        });
      return saving;
    }
  };
}

export type Editor = ReturnType<typeof createEditor>;
