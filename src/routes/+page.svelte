<script lang="ts">
  import ModulePlaceholder from '$lib/shell/ModulePlaceholder.svelte';
  import { getModule, HOME } from '$lib/shell/modules';
</script>

<ModulePlaceholder module={getModule(HOME)} />
