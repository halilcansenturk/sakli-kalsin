import type { Dictionary } from "@/lib/i18n";
import { CassetteIcon, EnvelopeIcon, PolaroidIcon, VinylIcon } from "@/components/icons/MemoryIcons";

const ITEMS = [
  { key: "song", Icon: VinylIcon },
  { key: "message", Icon: EnvelopeIcon },
  { key: "audio", Icon: CassetteIcon },
  { key: "photo", Icon: PolaroidIcon },
] as const;

export function MemoryTypeCards({ dict }: { dict: Dictionary }) {
  return (
    <ul className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 lg:grid-cols-4">
      {ITEMS.map(({ key, Icon }) => (
        <li
          key={key}
          className="group flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:bg-raised min-[400px]:flex-col"
        >
          <Icon className="h-14 w-14 shrink-0 transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105" />
          <div>
            <h3 className="font-display text-lg text-cream">{dict.types[key].title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{dict.types[key].body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
