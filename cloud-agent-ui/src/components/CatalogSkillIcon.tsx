import type { AgentNodeIconId } from "@/types";

type Props = { iconId: AgentNodeIconId; size?: number };

/** Iconos por skill y extras (catálogo, biblioteca, lienzo). */
export function CatalogSkillIcon({ iconId, size = 22 }: Props) {
  const svg = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (iconId) {
    case "":
      return (
        <svg {...svg} aria-hidden>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 8v4M12 16h.01" strokeLinecap="round" />
        </svg>
      );
    case "architect":
      return (
        <svg {...svg} aria-hidden>
          <path d="M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2z" />
        </svg>
      );
    case "openspec":
      return (
        <svg {...svg} aria-hidden>
          <path d="M8 4h11a1 1 0 0 1 1 1v5H8V4z" />
          <path d="M5 9h11v11a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V9z" />
          <path d="M10 13h6M10 16h4" strokeLinecap="round" />
        </svg>
      );
    case "backend":
      return (
        <svg {...svg} aria-hidden>
          <rect x="2" y="4" width="20" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      );
    case "data":
      return (
        <svg {...svg} aria-hidden>
          <ellipse cx="12" cy="6" rx="7" ry="2.5" />
          <path d="M5 6v5c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5V6" />
          <path d="M5 11v5c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5v-5" />
        </svg>
      );
    case "frontend":
      return (
        <svg {...svg} aria-hidden>
          <path d="M10 7L6 12l4 5" />
          <path d="M14 7l4 5-4 5" />
        </svg>
      );
    case "qa":
      return (
        <svg {...svg} aria-hidden>
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M8.5 12l2.5 2.5L16 9" />
        </svg>
      );
    case "admin":
      return (
        <svg {...svg} aria-hidden>
          <path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z" />
        </svg>
      );
    case "consultant":
      return (
        <svg {...svg} aria-hidden>
          <rect x="5" y="7" width="14" height="11" rx="1.5" fill="none" />
          <path d="M9 7V5.5a3 3 0 0 1 6 0V7" fill="none" />
          <path d="M9 12h6M9 15h4" strokeLinecap="round" />
        </svg>
      );
    case "analyst":
      return (
        <svg {...svg} aria-hidden>
          <path d="M4 19V5M4 19h16M7 15l3-4 3 2 4-6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="15" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="10" cy="11" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="13" cy="13" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="17" cy="7" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "devops":
      return (
        <svg {...svg} aria-hidden>
          <ellipse cx="12" cy="6.5" rx="3.5" ry="2" />
          <path d="M8.5 6.5v4c0 1.1 1.6 2 3.5 2s3.5-.9 3.5-2v-4" />
          <path d="M8.5 10.5v3.5c0 1.1 1.6 2 3.5 2s3.5-.9 3.5-2V10.5" />
          <path d="M12 15v3.5M9 21h6" />
        </svg>
      );
    case "mobile":
      return (
        <svg {...svg} aria-hidden>
          <rect x="7" y="3" width="10" height="18" rx="2" />
          <path d="M10 18h4" />
        </svg>
      );
    case "security":
      return (
        <svg {...svg} aria-hidden>
          <path d="M12 3l7 4v5c0 4-2.5 7-7 8.5C7.5 19 5 16 5 12V7l7-4z" />
          <path d="M9.5 11.5L11 13l3.5-3.5" />
        </svg>
      );
    default:
      return (
        <svg {...svg} aria-hidden>
          <rect x="4.5" y="4.5" width="15" height="15" rx="3" />
          <path d="M9 9.5h6M9 12.5h4M9 15.5h5" strokeLinecap="round" />
        </svg>
      );
  }
}
