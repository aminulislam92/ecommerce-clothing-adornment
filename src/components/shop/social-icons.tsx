// ব্র্যান্ড আইকন — lucide-এ নেই, তাই ছোট নিজস্ব SVG
type P = { className?: string };
const base = { viewBox: "0 0 24 24", "aria-hidden": true } as const;

export const FacebookIcon = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M14 8h2.5V4.6c-.4-.1-1.6-.2-2.9-.2C10.8 4.4 9.5 6 9.5 8.7V11H7v3.5h2.5V22H13v-7.5h2.6l.4-3.5h-3V9c0-.6.4-1 1-1z" />
  </svg>
);
export const InstagramIcon = ({ className }: P) => (
  <svg {...base} className={className} fill="none" stroke="currentColor" strokeWidth={2}>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
  </svg>
);
export const TiktokIcon = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M16.6 3h-3.2v12.1a2.8 2.8 0 1 1-2.8-2.8c.3 0 .6 0 .9.1V9.2a6.1 6.1 0 1 0 5.1 6V9a7.6 7.6 0 0 0 4.4 1.4V7.2A4.4 4.4 0 0 1 16.6 3z" />
  </svg>
);
export const YoutubeIcon = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor">
    <path
      fillRule="evenodd"
      d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3L10 15z"
    />
  </svg>
);
export const WhatsappIcon = ({ className }: P) => (
  <svg {...base} className={className} fill="currentColor">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.7-.3-1.4-.7-2-1.3-.6-.5-1-1.1-1.4-1.8-.1-.2 0-.4.1-.5l.4-.4.3-.4v-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.6.6-.9 1.4-.9 2.2 0 .9.4 1.8 1 2.6 1.1 1.6 2.5 2.9 4.2 3.7 1.6.7 2.2.8 3 .6.5-.1 1.4-.6 1.6-1.2.2-.6.2-1.1.1-1.2l-.2-.2z" />
  </svg>
);
