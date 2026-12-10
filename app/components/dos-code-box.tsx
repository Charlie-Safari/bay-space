"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type DosCodeBoxProps = {
  ariaLabel: string;
  id: string;
  label: string;
  maxLength: number;
  message?: string;
  muted?: boolean;
  autoFocus?: boolean;
  inputMode?: "numeric" | "text";
  onSubmitCode: (code: string) => void;
  shouldSubmitCode?: (code: string) => boolean;
};

export default function DosCodeBox({
  ariaLabel,
  id,
  label,
  maxLength,
  message,
  muted = false,
  autoFocus = false,
  inputMode = "text",
  onSubmitCode,
  shouldSubmitCode,
}: DosCodeBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  function normalizeCode(value: string) {
    const pattern = inputMode === "numeric" ? /\D/g : /[^a-z0-9]/gi;

    return value.replace(pattern, "").slice(0, maxLength);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const nextCode = normalizeCode(event.target.value);

    setCode(nextCode);

    if (nextCode.length === maxLength || shouldSubmitCode?.(nextCode)) {
      onSubmitCode(nextCode);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmitCode(inputMode === "numeric" ? code.padStart(maxLength, "0") : code);
  }

  return (
    <form
      onSubmit={handleSubmit}
      onPointerDown={() => inputRef.current?.focus()}
      className={`w-full max-w-sm border-2 bg-black p-3 font-[Courier_New,Courier,monospace] ${
        muted
          ? "border-[#72c16a] shadow-[0_0_14px_rgba(114,193,106,0.14)]"
          : "border-[#39ff14] shadow-[0_0_18px_rgba(57,255,20,0.18)]"
      }`}
      aria-label={ariaLabel}
    >
      <label
        htmlFor={id}
        className={`mb-2 block text-xs font-bold uppercase tracking-[0.24em] ${muted ? "text-[#bfd0bc]" : "text-[#d7ffd0]"}`}
      >
        {label}
      </label>
      <div
        className={`flex items-center gap-2 border bg-[#001100] px-2 py-2 ${
          muted
            ? "border-[#356f31] shadow-[inset_0_0_10px_rgba(114,193,106,0.12)]"
            : "border-[#1d7f12] shadow-[inset_0_0_12px_rgba(57,255,20,0.14)]"
        }`}
      >
        <div className="relative min-h-9 flex-1">
          <input
            ref={inputRef}
            id={id}
            inputMode={inputMode}
            pattern={inputMode === "numeric" ? "[0-9]*" : "[a-zA-Z0-9]*"}
            autoComplete="off"
            maxLength={maxLength}
            value={code}
            onChange={handleChange}
            placeholder="Enter a code"
            className="absolute inset-0 w-full bg-transparent px-2 text-base leading-none outline-none"
          />
        </div>
        <button type="submit" className="min-h-9 rounded-xl border border-[#72c16a] px-3 text-sm text-[#d7ffd0]">
          Open
        </button>
      </div>
      {message ? (
        <p className={`mt-3 min-h-4 text-xs uppercase tracking-[0.18em] ${muted ? "text-[#bfd0bc]" : "text-[#d7ffd0]"}`}>
          {message}
        </p>
      ) : null}
    </form>
  );
}
