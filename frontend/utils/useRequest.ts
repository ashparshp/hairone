import { useEffect, useState } from "react";
import api from "../services/api";

type Question = { method?: "get" | "post"; url: string; data?: object };
type Answer<T> = { to: string; turn: number; data?: T; problem?: string };

/** What to tell the person when a request fails. */
export const describeProblem = (e: any): string =>
  e?.response?.data?.message ||
  (e?.response
    ? "Something went wrong. Please try again."
    : "We can’t reach HairOne. Please check your internet and try again.");

/**
 * Asks the server whenever the question changes. A late answer to an older
 * question is dropped, so it cannot replace what the person is waiting for.
 */
export function useRequest<T>(question: Question) {
  const to = JSON.stringify(question);
  const [turn, setTurn] = useState(0);
  const [answer, setAnswer] = useState<Answer<T> | null>(null);

  useEffect(() => {
    const request = new AbortController();
    const settle = (result: Pick<Answer<T>, "data" | "problem">) => {
      if (!request.signal.aborted) setAnswer({ to, turn, ...result });
    };
    api.request<T>({ ...JSON.parse(to), signal: request.signal }).then(
      (res) => settle({ data: res.data }),
      (e) => settle({ problem: describeProblem(e) }),
    );
    return () => request.abort();
  }, [to, turn]);

  const current = answer?.to === to ? answer : null;
  const loading = current?.turn !== turn;
  return {
    /** Stays while the same question is asked again. */
    data: current?.data,
    problem: loading ? undefined : current?.problem,
    loading,
    reload: () => setTurn((n) => n + 1),
  };
}
