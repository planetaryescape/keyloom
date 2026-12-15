import "./configs.css";

export function EditingStatus({ name, onKeyboard, verified, boardName, onPutOn }: { name: string; onKeyboard: string; verified: boolean; boardName: string; onPutOn: () => void }) {
  return (
    <div className="config-editing" role="status">
      <span className="config-editing-what">Editing <b>{name}</b></span>
      <span className="config-editing-sep" aria-hidden="true">·</span>
      {verified
        ? <span className="config-on config-editing-other"><i aria-hidden="true" />{onKeyboard} is on your {boardName}</span>
        : <span className="config-editing-other">{onKeyboard} is selected for your {boardName}</span>}
      <button type="button" className="config-editing-put" aria-label={`Put ${name} on your ${boardName}`} onClick={onPutOn}>
        <span className="config-editing-put-long">Put {name} on it</span>
        <span className="config-editing-put-short">Put on</span>
      </button>
    </div>
  );
}
