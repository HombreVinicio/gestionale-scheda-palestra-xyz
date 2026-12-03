import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft, CheckCheck, LockKeyhole, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/app-shell";
import { ConfirmModal } from "@/components/confirm-modal";
import { useTraining } from "@/components/training-provider";
import { closeSession, previousCompletedSession, sessionSnapshot, supersetClass, updateWorkoutNote
} from "@/lib/training";
import { WorkoutExercise } from "@/components/workout-exercise";
export const Route = createFileRoute("/sessione")({
  head: () => ({
    meta: [
      { title: "Allenamento in corso · SERIE" },
      {
        name: "description",
        content: "Registra peso e ripetizioni per ogni serie del tuo allenamento.",
      },
      { property: "og:title", content: "Allenamento in corso · SERIE" },
      {
        property: "og:description",
        content: "Serie previste, risultati precedenti e registrazione di peso e ripetizioni.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Workout,
});
function Workout() {
  const { state, update, ready, saveError } = useTraining();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const session = state.sessions.find((s) => s.id === state.currentSessionId);
  const block = state.blocks.find((b) => b.id === session?.blockId);
  if (!ready) return <p className="text-muted">Caricamento allenamento…</p>;
  if (!session || !block)
    return (
      <div className="empty-state">
        <CheckCheck size={40} />
        <h2>Nessun allenamento in corso</h2>
        <Button asChild>
          <Link to="/">Vai all’allenamento</Link>
        </Button>
      </div>
    );
  const snapshot = sessionSnapshot(session, block);
  const all = snapshot.exercises.flatMap((e) => (session.results[e.id] ?? []).slice(0, e.sets));
  const previous = previousCompletedSession(state, session);
  const count = all.filter((s) => s.done).length;
  const change = (
    exerciseId: string,
    index: number,
    field: "weight" | "reps" | "done",
    value: string | boolean,
  ) =>
    update((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === session.id
          ? {
              ...x,
              results: {
                ...x.results,
                [exerciseId]: (x.results[exerciseId] ?? []).map((row, i) =>
                  i === index
                    ? { ...row, [field]: value, ...(field !== "done" ? { done: false } : {}) }
                    : row,
                ),
              },
            }
          : x,
      ),
    }));
  return (
    <div className="content-narrow">
      <Link to="/" className="back-link">
        <ArrowLeft size={15} /> Allenamento
      </Link>
      <PageHeading
        eyebrow={`${snapshot.blockName} · SETTIMANA ${session.week}`}
        title={`Giorno ${session.day}`}
      />
      <div className="session-summary">
        <span className="tag">
          {count} / {all.length} serie
        </span>
        <Button asChild variant="ghost" size="icon" title="Modifica blocco">
          <Link to="/modifica-blocco" aria-label="Modifica blocco">
            <Pencil />
          </Link>
        </Button>
        <span className="save-status">
          <LockKeyhole size={12} />
          {saveError ? "Salvataggio non riuscito" : "Salvato sul dispositivo"}
        </span>
      </div>
      {block.pendingNotes?.length ? (
        <p className="notice">
          {block.pendingNotes.length} indicazioni da verificare nella{" "}
          <Link to="/modifica-blocco" className="accent-text">
            scheda
          </Link>
          .
        </p>
      ) : null}
      {snapshot.exercises.map((e, i) => (
        <WorkoutExercise
          key={`${session.id}-${e.id}`}
          superset={supersetClass(snapshot.exercises, i)}
          exercise={e}
          index={i}
           rows={(session.results[e.id] ?? []).slice(0, e.sets)}
          previous={previous}
          change={change}
           onNoteChange={(text) => update((s) => updateWorkoutNote(s, session.id, e.id, text))}
        />
      ))}
      <div className="sticky-action">
        <span className="tiny text-muted">{all.length - count} serie mancanti</span>
        <Button onClick={() => setConfirm(true)}>
          <CheckCheck />
          Chiudi allenamento
        </Button>
      </div>
      {confirm && (
        <ConfirmModal
          title="Chiudere l’allenamento?"
          description={
            count === all.length
              ? "Tutte le serie sono completate. I risultati saranno aggiunti allo storico e sarà proposta la giornata successiva."
              : `Hai completato ${count} di ${all.length} serie. I valori inseriti saranno conservati, anche quelli delle serie non completate. La giornata successiva sarà proposta.`
          }
          confirm="Conferma chiusura"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            update((s) => closeSession(s, session.id));
            setConfirm(false);
            void navigate({ to: "/" });
          }}
        />
      )}
    </div>
  );
}
