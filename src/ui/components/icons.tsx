/** Inline SVG icon set (currentColor, decorative). Spec: docs/specs/ui-kit.md */
import type { ComponentChildren } from 'preact';

const VIEWBOX = '0 0 24 24';

function Svg({ children }: { children: ComponentChildren }) {
  return (
    <svg
      class="ui-icon"
      viewBox={VIEWBOX}
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="square"
      stroke-linejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const IconPlay = () => (
  <Svg>
    <path d="M7 4l13 8-13 8z" fill="currentColor" />
  </Svg>
);
export const IconPause = () => (
  <Svg>
    <path d="M7 4v16M17 4v16" />
  </Svg>
);
export const IconClose = () => (
  <Svg>
    <path d="M5 5l14 14M19 5L5 19" />
  </Svg>
);
export const IconBack = () => (
  <Svg>
    <path d="M15 4l-8 8 8 8" />
  </Svg>
);
export const IconRestart = () => (
  <Svg>
    <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" />
  </Svg>
);
export const IconSettings = () => (
  <Svg>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
  </Svg>
);
