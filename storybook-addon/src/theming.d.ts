import type * as emotion from "storybook/theming/emotion";

declare module "storybook/theming" {
  export const styled: typeof emotion.styled;
  export const useTheme: typeof emotion.useTheme;
}
