import { createFileRoute, redirect } from '@tanstack/react-router';
import { readOptionalString } from '@/lib/searchParams';

export interface FeedsRedirectSearchParams {
  add?: string;
}

export type FeedsSearchParams = FeedsRedirectSearchParams;

export const Route = createFileRoute('/feeds')({
  validateSearch: (
    search: Record<string, unknown>,
  ): FeedsRedirectSearchParams => ({
    add: readOptionalString(search.add),
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/',
      replace: true,
      search: search.add ? { add: search.add } : {},
    });
  },
  component: () => null,
});
