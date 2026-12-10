type TerminalLoadingShellProps = {
  label?: string;
  title?: string;
};

export default function TerminalLoadingShell({
  label = "Bay Space",
  title = "Loading stories",
}: TerminalLoadingShellProps) {
  return (
    <div
      aria-live="polite"
      aria-busy="true"
      className="bay-glass w-full px-6 py-7 text-(--bay-text)"
    >
      <p className="bay-eyebrow">
        {label}
      </p>
      <div className="mt-5 grid gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
          {title}
        </h1>
        <div className="grid gap-2">
          <span className="h-2 w-3/4 max-w-xl rounded-full bg-white/15" />
          <span className="h-2 w-1/2 max-w-md rounded-full bg-white/10" />
          <span className="h-2 w-2/3 max-w-lg rounded-full bg-white/5" />
        </div>
        <p className="text-sm text-(--bay-muted)">
          Gathering the latest stories…
        </p>
      </div>
    </div>
  );
}
