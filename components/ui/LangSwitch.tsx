import { setLanguage } from "@/app/lang-actions";
import { LANGUAGES, type Lang } from "@/lib/i18n";

/** EN | हिं in the header. Each language is written in itself, so anyone can find theirs. Works without JavaScript. */
export function LangSwitch({ lang }: { lang: Lang }) {
  return (
    <form action={setLanguage} className="seg" aria-label="Language / भाषा">
      {LANGUAGES.map((l) => (
        <button key={l.code} type="submit" name="lang" value={l.code} aria-pressed={l.code === lang} lang={l.code} title={l.native} data-agent={`lang.${l.code}`}>
          {l.short}
        </button>
      ))}
    </form>
  );
}
