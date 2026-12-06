import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const customTwMerge = extendTailwindMerge({
  override: {
    classGroups: {
      "font-size": [
        {
          text: [
            "hero-lg",
            "hero",
            "kpi",
            "page-title",
            "modal-title",
            "body-lg",
            "card-title",
            "body",
            "button",
            "button-sm",
            "label",
            "table-header",
            "table-cell",
            "badge",
            "caption",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return customTwMerge(clsx(inputs));
}
