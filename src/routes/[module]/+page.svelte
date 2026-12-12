<script lang="ts">
  import ModulePlaceholder from '$lib/shell/ModulePlaceholder.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<ModulePlaceholder module={data.module} />
