import { error } from '@sveltejs/kit';
import { moduleFromPath } from '$lib/shell/modules';
import type { PageLoad } from './$types';

// Placeholder route: a module gets its own route folder once it has a real screen.
export const load: PageLoad = ({ params }) => {
  const module = moduleFromPath(`/${params.module}`);
  if (!module) error(404);
  return { module };
};
