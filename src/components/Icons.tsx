type IconProps = { className?: string };

export function IconQueue({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9.2l-3.7 3.1A.8.8 0 0 1 4 18.5z"
        opacity=".95"
      />
    </svg>
  );
}

export function IconPeople({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8.5 10.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6m7 1.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8M3.5 19c0-2.6 2.3-4.6 5-4.6s5 2 5 4.6v.5H3.5zm9.7-.1c.4-1.3 1.2-2.4 2.3-3.1 1 .4 2.1.6 3.2.6 1.6 0 3-.5 4-1.3v4H13.2z"
      />
    </svg>
  );
}

export function IconTemplate({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3m1 5v2h8V8zm0 4v2h8v-2zm0 4v2h5v-2z"
      />
    </svg>
  );
}

export function IconInstall({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3a1 1 0 0 1 1 1v8.2l2.4-2.4a1 1 0 1 1 1.4 1.4l-4.1 4.1a1 1 0 0 1-1.4 0L7.2 11.2a1 1 0 1 1 1.4-1.4L11 12.2V4a1 1 0 0 1 1-1M5 17.5A2.5 2.5 0 0 1 7.5 15h9a2.5 2.5 0 0 1 2.5 2.5V20H5z"
      />
    </svg>
  );
}

export function IconPlus({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 5a1 1 0 0 1 1 1v5h5a1 1 0 1 1 0 2h-5v5a1 1 0 1 1-2 0v-5H6a1 1 0 1 1 0-2h5V6a1 1 0 0 1 1-1"
      />
    </svg>
  );
}

export function IconClose({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M6.7 6.7a1 1 0 0 1 1.4 0L12 10.6l3.9-3.9a1 1 0 1 1 1.4 1.4L13.4 12l3.9 3.9a1 1 0 1 1-1.4 1.4L12 13.4l-3.9 3.9a1 1 0 1 1-1.4-1.4L10.6 12 6.7 8.1a1 1 0 0 1 0-1.4"
      />
    </svg>
  );
}
