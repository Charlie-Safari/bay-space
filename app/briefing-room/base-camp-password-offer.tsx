"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import styles from "./base-camp-password-offer.module.css";

type PasswordCredentialConstructor = new (credential: {
  id: string;
  password: string;
}) => Credential;

function getPasswordCredentialConstructor() {
  const { PasswordCredential } = window as Window & {
    PasswordCredential?: PasswordCredentialConstructor;
  };
  return window.isSecureContext && typeof navigator.credentials?.store === "function"
    ? PasswordCredential
    : undefined;
}

export default function BaseCampPasswordOffer({ member }: { member: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const claim = useRef<Promise<boolean> | null>(null);
  const saving = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const [showOffer, setShowOffer] = useState(false);
  const [manualSave, setManualSave] = useState(false);
  const [password, setPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveUnavailable, setSaveUnavailable] = useState(false);

  useEffect(() => {
    let mounted = true;
    claim.current ??= fetch(`/api/members/${encodeURIComponent(member)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "claim-base-camp-password-offer" }),
    }).then(async (response) => response.ok && (await response.json()).show === true)
      .catch(() => false);

    void claim.current.then((show) => {
      if (!mounted || !show) return;
      setManualSave(!getPasswordCredentialConstructor());
      setShowOffer(true);
    });
    return () => { mounted = false; };
  }, [member]);

  useEffect(() => {
    if (showOffer && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      heading.current?.focus();
    }
  }, [showOffer]);

  function resetOffer() {
    setPassword("");
    setShowOffer(false);
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password || saving.current) return;

    const PasswordCredential = getPasswordCredentialConstructor();
    const enteredPassword = password;
    setPassword("");
    if (!PasswordCredential) {
      setManualSave(true);
      return;
    }

    saving.current = true;
    setIsSaving(true);
    try {
      // Only the user's chosen browser manager receives this re-entered value.
      await navigator.credentials.store(new PasswordCredential({ id: member, password: enteredPassword }));
      dialog.current?.close();
    } catch {
      setSaveUnavailable(true);
      setManualSave(true);
    } finally {
      saving.current = false;
      setIsSaving(false);
    }
  }

  if (!showOffer) return null;

  return (
    <dialog
      ref={dialog}
      className={styles.offer}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={resetOffer}
    >
      <div className={styles.arrival}>Base Camp arrival</div>
      <h2 ref={heading} tabIndex={-1} id={titleId}>Save your login for later?</h2>
      <p id={descriptionId} className={styles.description}>
        Keep your Explorer ID and password in your password manager so you can look them up later.
      </p>
      <label className={styles.field}>
        Explorer ID
        <input type="text" value={member} readOnly autoComplete="off" />
      </label>
      {manualSave ? (
        <div className={styles.instructions}>
          {saveUnavailable ? <p role="status">Your browser couldn’t save this entry directly.</p> : null}
          <p>
            Open your password manager and add a login for <strong>{window.location.host}</strong>.
            Use your Explorer ID as the username and enter your password there.
          </p>
          <p>On iPhone, open the Passwords app and tap + to add it.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.skip} onClick={() => dialog.current?.close()}>Skip</button>
            <button type="button" className={styles.save} onClick={() => dialog.current?.close()}>Done</button>
          </div>
        </div>
      ) : (
        <form className={styles.setup} autoComplete="off" onSubmit={savePassword}>
          <label className={styles.field}>
            Password
            <input
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={password}
              maxLength={24}
              placeholder="Enter the password you just created"
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <div className={styles.actions}>
            <button type="button" className={styles.skip} onClick={() => dialog.current?.close()}>Skip</button>
            <button type="submit" className={styles.save} disabled={!password || isSaving}>
              {isSaving ? "Opening password manager…" : "Save to password manager"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
