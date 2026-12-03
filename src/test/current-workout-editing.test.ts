import { describe, expect, it } from "vitest";
import { blockValidationIssues, validBlock } from "@/components/block-editor";
import { beginSession, initialState, migrateState, parseBackup, saveBlock, updateWorkoutNote } from "@/lib/training";

function startedWorkout() {
  const state = migrateState(initialState());
  const block = state.blocks[0];
  if (!block) throw new Error("Blocco mancante");
  block.dayOrder = ["A", "B"];
  block.plan.A = [{ id: "lat", name: "Lat", sets: 3, reps: "10", note: "Presa larga", muscle: "" }];
  const started = beginSession(state, "A");
  const session = started.sessions.at(-1);
  if (!session) throw new Error("Sessione mancante");
  session.results["lat"] = [
    { weight: "40", reps: "10", done: true },
    { weight: "35", reps: "9", done: false },
    { weight: "30", reps: "8", done: true },
  ];
  return { started, block, session };
}

describe("Correzioni durante l’allenamento", () => {
  it("individua la serie mancante anche in una giornata diversa senza richiedere un ruolo", () => {
    const { block } = startedWorkout();
    block.plan.B = [{ id: "curl", name: "Curl bil Ez", sets: 2, reps: "", note: "", muscle: "", seriesTargets: [{ role: "", reps: "7–10" }, { role: "", reps: "" }] }];
    expect(blockValidationIssues(block)).toEqual([{ day: "B", exerciseId: "curl", message: "Giorno B · Curl bil Ez · Serie 2: ripetizioni mancanti" }]);
    expect(validBlock(block)).toBe(false);
    const target = block.plan.B[0]?.seriesTargets?.[1];
    if (!target) throw new Error("Serie mancante");
    target.reps = "7–10";
    expect(validBlock(block)).toBe(true);
  });
  it("segnala una giornata vuota e il nome del blocco mancante", () => {
    const { block } = startedWorkout();
    block.name = " ";
    block.plan.B = [];
    expect(blockValidationIssues(block)).toEqual([
      { message: "Nome del blocco mancante" },
      { day: "B", message: "Giorno B: aggiungi un esercizio oppure rimuovi la giornata" },
    ]);
  });
  it("applica le prescrizioni alla sessione in corso mantenendo risultati e storico", () => {
    const { started, block, session } = startedWorkout();
    const history = structuredClone(started.sessions.slice(0, -1));
    const draft = structuredClone(block);
    const exercise = draft.plan.A[0];
    if (!exercise) throw new Error("Esercizio mancante");
    exercise.reps = "6–7 + 8–10 + 12";
    const saved = parseBackup(JSON.stringify(saveBlock(started, draft, true)));
    expect(saved.sessions.at(-1)?.snapshot?.exercises[0]?.seriesTargets?.map((target) => target.reps)).toEqual(["6–7", "8–10", "12"]);
    expect(saved.sessions.at(-1)?.results).toEqual(session.results);
    expect(saved.sessions.slice(0, -1)).toEqual(history);
  });
  it("aggiunge serie vuote e conserva risultati rimossi senza associarli ad altri esercizi", () => {
    const { started, block, session } = startedWorkout();
    const draft = structuredClone(block);
    draft.plan.A = [
      { id: "new", name: "Nuovo", sets: 2, reps: "12", note: "", muscle: "" },
      { id: "lat", name: "Lat", sets: 4, reps: "10", note: "", muscle: "" },
    ];
    const grown = saveBlock(started, draft, true);
    expect(grown.sessions.at(-1)?.results["lat"]?.slice(0, 3)).toEqual(session.results["lat"]);
    expect(grown.sessions.at(-1)?.results["lat"]?.[3]).toEqual({ weight: "", reps: "", done: false });
    expect(grown.sessions.at(-1)?.results["new"]).toEqual(Array.from({ length: 2 }, () => ({ weight: "", reps: "", done: false })));
    draft.plan.A = draft.plan.A.filter((e) => e.id === "new");
    const removed = parseBackup(JSON.stringify(saveBlock(grown, draft, true)));
    expect(removed.sessions.at(-1)?.snapshot?.exercises.map((e) => e.id)).toEqual(["new"]);
    expect(removed.sessions.at(-1)?.results["lat"]?.[0]).toEqual({ weight: "40", reps: "10", done: true });
  });
  it("salva note personali nell’allenamento corrente, nella scheda e nel backup senza cambiare storico o coach", () => {
    const { started, block, session } = startedWorkout();
    const history = structuredClone(started.sessions.slice(0, -1));
    started.editorDraft = { mode: "edit", block: structuredClone(block), source: "", imported: false };
    const saved = parseBackup(JSON.stringify(updateWorkoutNote(started, session.id, "lat", "Presa più stretta")));
    expect(saved.sessions.at(-1)?.snapshot?.exercises[0]?.personalNote).toBe("Presa più stretta");
    expect(saved.blocks[0]?.plan.A[0]?.personalNote).toBe("Presa più stretta");
    expect(saved.editorDraft?.block.plan.A[0]?.personalNote).toBe("Presa più stretta");
    expect(saved.sessions.at(-1)?.snapshot?.exercises[0]?.note).toBe("Presa larga");
    expect(saved.sessions.at(-1)?.results).toEqual(session.results);
    expect(saved.sessions.slice(0, -1)).toEqual(history);
    expect(updateWorkoutNote(saved, history[0]?.id ?? "", "a1", "Non consentita")).toBe(saved);
  });
});