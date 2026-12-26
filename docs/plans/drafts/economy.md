# Items and economy

System 6 in the [design overview](overview.md#systems).

## Items

Item data is in `src/content/data/items.json`. Each has a kind, a price, and a
weight.

| Kind | Used for |
|---|---|
| Food, drink | Eaten from the pack. Better food lifts mood |
| Weapon, armour, trinket | Equipped, one of each. Used in combat (M3); trinkets add to a skill |
| Medicine | Treats wounds (M3) |
| Gear | Works by being carried: bedroll, torches, rope, a cooking pot |
| Goods | Bought cheap in one land and sold dear in another |
| Treasure | Sold, or kept for a story |

**Weight.** The party carries `20 + 6 × Might` for each member. Over that,
the road takes a quarter longer. Over twice that, the party cannot travel.

## Money

One coin, the **silver**. A loaf is 1, a day's labour is 5, a good sword 80.

## Markets

- Villages sell food, drink, and a few plain goods. Towns sell most things.
  Cities sell everything, including the finest.
- Stock is rolled for each settlement when the player first trades there, and
  again every 7 days.
- **Price** = base × land × order × season × haggling:
  - *Land:* each terrain makes some goods (−30%) and lacks others (+40%).
  - *Order:* as civil order falls (M7), prices rise, food most of all.
  - *Season:* food costs a quarter more in winter.
  - *Haggling:* each point of the best Persuasion bonus above 5 is worth 1%,
    to at most 15%.
- Shops buy at 45% of their selling price, goods at 80%, so carrying goods
  between lands is a living, and dangerous one when the roads go bad. A place
  never pays more for something than it charges.

## Work

In any settlement the player can work a day for a wage: 8 hours for 4 to 9
silver by their best useful skill. It is slow and safe, so nobody is ever
stranded without a coin.
