import type { Crew } from "@/lib/match";
import { IconCrown, IconShield } from "./icons";

/** Uses the crew's logo when one is registered; otherwise a neutral emblem (never a copied character). */
export function CrewCrest({ crew, small }: { crew: Pick<Crew, "slug" | "name" | "logo_url">; small?: boolean }) {
  return (
    <div className={`crest${small ? " sm" : ""}`} aria-hidden>
      {crew.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={crew.logo_url} alt="" width={56} height={56} style={{ borderRadius: "50%" }} />
      ) : crew.slug === "alpha" ? (
        <IconCrown />
      ) : crew.slug === "bravo" ? (
        <IconShield />
      ) : (
        <span className="mono">{crew.name.trim().charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
}
