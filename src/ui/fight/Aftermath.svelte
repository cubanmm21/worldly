<!--
  What a fight leaves behind, on the last card of it: what was learned, and who
  goes on with which injury. The rules are core's; asking twice gives the same.

  Depends on: core/fight.
-->
<script lang="ts">
  import { aftermath, type Bout } from '../../core/fight';

  let { bout }: { bout: Bout } = $props();

  const after = $derived(bout.fight.ending && aftermath(bout));
  const hurt = $derived(
    (after?.party ?? []).flatMap(({ id, alive, injuryId }) => {
      const name = bout.fight.fighters.find((f) => f.id === id)?.name ?? '';
      if (!alive) return [`${name} is dead.`];
      const injury = injuryId === null ? undefined : bout.content.injuries[injuryId];
      return injury ? [`${name}: ${injury.name.toLowerCase()}. ${injury.description}`] : [];
    }),
  );
</script>

{#each hurt as line (line)}
  <p>{line}</p>
{/each}
{#if after && after.xp > 0 && after.party.some((p) => p.alive)}
  <p>You learn from it: {after.xp} experience.</p>
{/if}
