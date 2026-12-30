import { useEffect, useId, useState } from "react";
import { ProviderModelsResponseSchema, type ProviderModelsRequest } from "../../api/http.ts";
import { request } from "../api-write.ts";

type Props = {
  token: string;
  query: ProviderModelsRequest;
  value: string;
  onChange: (value: string) => void;
  available: boolean;
  placeholder: string;
};

function useModelList({ token, query, available }: Pick<Props, "token" | "query" | "available">) {
  const { provider, endpoint, apiKey, forgetKey } = query;
  const [attempt, setAttempt] = useState(0);
  const [models, setModels] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!available || (provider !== "codex" && !attempt)) return;
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);
    setProblem("");
    request("POST", "/api/chat/provider/models", token, ProviderModelsResponseSchema, signal, { provider, endpoint, apiKey, forgetKey })
      .then(result => {
        if (signal.aborted) return;
        setModels(result.models);
      }, error => {
        if (!signal.aborted) setProblem(error instanceof Error ? error.message : "Enter a model ID.");
      })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, provider, endpoint, apiKey, forgetKey, attempt, available]);

  return { models, problem, loading, load: () => setAttempt(n => n + 1) };
}

export function ModelField({ token, query, value, onChange, available, placeholder }: Props) {
  const id = useId();
  const [manual, setManual] = useState(false);
  const { models, problem, loading, load } = useModelList({ token, query, available });
  const list = models.length > 0 && !manual;
  return <div className="provider-model">
    <div className="model-label">
      <label htmlFor={id}>{list ? "Model" : "Model ID"}</label>
      {models.length ? (
        <button type="button" className="link-button" onClick={() => setManual(!manual)}>{list ? "Enter model ID" : "Choose from list"}</button>
      ) : available ? (
        <button type="button" className="link-button" disabled={loading} onClick={() => { setManual(false); load(); }}>
          {loading ? "Loading models…" : "List models"}
        </button>
      ) : null}
    </div>
    {list ? (
      <ModelList id={id} value={value} models={models} onChange={onChange} />
    ) : (
      <input id={id} required placeholder={placeholder} spellCheck={false} autoComplete="off" value={value} onChange={event => { setManual(true); onChange(event.target.value); }} />
    )}
    {query.provider === "codex" && list ? <span className="muted">Codex lists its built-in models. Access depends on your account.</span> : null}
    {problem ? <span role="status" className="muted">{problem}</span> : null}
  </div>;
}

function ModelList({ id, value, models, onChange }: Pick<Props, "value" | "onChange"> & { id: string; models: string[] }) {
  const options = value && !models.includes(value) ? [value, ...models] : models;
  return (
    <select id={id} required value={value} onChange={event => onChange(event.target.value)}>
      {!value ? <option value="" disabled>Choose a model</option> : null}
      {options.map(model => <option key={model} value={model}>{model}</option>)}
    </select>
  );
}
