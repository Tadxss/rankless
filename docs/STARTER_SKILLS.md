# Rankless — Starter Skill Draft

This is a content-first draft for the MVP. The goal is to define a small, playable starter pool before the UI and engine are fully wired up.

## Design goal

The first skill set should feel readable and distinct:

- D/C skills are simple and reliable
- B/A skills introduce more interesting tactical pressure
- S skills feel build-defining and memorable
- each tier should include at least one skill for each major effect family: offense, defense, sustain, utility, and status
- one legendary trait should create a strong identity hook

## Suggested starter pool

The MVP roster target is 25 skills: 5 per tier, with the first batch designed to feel readable and distinct while still leaving room for later expansion.

### D-tier

1. Quick Jab
   - Type: attack_buff
   - Effect: +5% attack for 2 ticks, passive
   - Purpose: simple early-game damage booster

2. Iron Skin
   - Type: defense_buff
   - Effect: +8% defense, passive
   - Purpose: early survivability

3. Minor Poison
   - Type: dot
   - Effect: 4% max HP damage per tick for 2 ticks, 10% proc
   - Purpose: introduces status pressure

4. Sure Step
   - Type: utility
   - Effect: +3% crit chance, passive
   - Purpose: low-risk offensive scaling

5. Guarding Grip
   - Type: defense_buff
   - Effect: +6% defense for 1 tick, 15% proc
   - Purpose: reactive defense skill

Note: D-tier is intentionally front-loaded with offense, defense, utility, and status coverage, while keeping every effect small and easy to understand.

### C-tier

6. Vampiric Strike
   - Type: heal
   - Effect: 8% of damage dealt returned as healing, 20% proc
   - Purpose: sustain-focused offense

7. Guard Break
   - Type: debuff
   - Effect: lowers enemy defense by 10% for 2 ticks, 15% proc
   - Purpose: anti-tank counterplay

8. Spark Burst
   - Type: damage
   - Effect: +10% damage, 15% proc
   - Purpose: simple offensive burst

9. Stonewall
   - Type: defense_buff
   - Effect: +12% defense, passive
   - Purpose: dependable tank option

10. Tidal Rush
   - Type: utility
   - Effect: +6% attack speed equivalent, 20% proc
   - Purpose: tempo and tick pressure

Note: C-tier introduces the first real mix of sustain, debuff, and utility while staying broadly readable.

### B-tier

11. Blazing Slash
   - Type: damage + dot
   - Effect: +15% damage, and a 4% burn effect for 3 ticks on proc
   - Purpose: hybrid offense

12. Bulwark Stance
   - Type: defense_buff + hot
   - Effect: +15% defense and +5% HP regen per tick, passive
   - Purpose: strong defensive identity

13. Rending Hook
   - Type: debuff + damage
   - Effect: 10% defense reduction and +10% damage on proc
   - Purpose: pressure combo skill

14. Storm Pulse
   - Type: utility
   - Effect: +10% crit multiplier on proc
   - Purpose: high-impact burst scaling

15. Ember Step
   - Type: utility
   - Effect: +8% attack speed equivalent for 3 ticks, 20% proc
   - Purpose: tempo and reactive burst option

Note: B-tier is where the roster starts to feel like it has real build identity rather than just single-purpose passives.

### A-tier

16. Rending Slash
   - Type: damage + dot
   - Effect: +20% damage and bleed for 3 ticks, 25% proc
   - Purpose: strong damage spike

17. Chain Lightning
   - Type: damage
   - Effect: +12% damage to the current target and a splash hit to the next stage target, 20% proc
   - Purpose: broad scope and flashy effect

18. Sacred Ward
   - Type: heal + defense_buff
   - Effect: heals 20% max HP and adds 10% defense for 2 ticks, 20% proc
   - Purpose: strong support-style defensive tool

19. Crimson Onslaught
   - Type: damage + heal
   - Effect: +18% damage on proc and restores 6% max HP when it lands
   - Purpose: aggressive sustain hybrid

20. Tempest Barrage
   - Type: utility
   - Effect: +12% crit chance for 2 ticks, 20% proc
   - Purpose: high-ceiling offensive tempo

Note: A-tier is the first tier where multiple effect families are stacked into one identity, but each skill still reads clearly.

### S-tier

21. Sacred Mend
   - Core effect: heal 25% max HP, 20% proc
   - Unique secondary effect: grants 15% damage reduction for 2 ticks after healing
   - Purpose: flagship sustain skill

22. Berserker’s Edge
   - Core effect: +30% damage, 25% proc
   - Unique secondary effect: each consecutive proc increases the next proc magnitude by 5%, up to 3 stacks
   - Purpose: high-ceiling offensive identity

23. Eclipse Barrage
   - Core effect: +25% damage, 20% proc
   - Unique secondary effect: the first proc each stage applies a brief burst of extra damage to the target
   - Purpose: stage-opening pressure skill

24. Aegis Nova
   - Core effect: +20% defense for 3 ticks, 20% proc
   - Unique secondary effect: converts the next incoming hit into a shielded absorb
   - Purpose: defensive apex skill

25. Starfall Reign
   - Core effect: +22% damage and +8% crit chance, 20% proc
   - Unique secondary effect: the next proc after a crit becomes empowered and deals bonus damage
   - Purpose: high-swing offensive finisher

Note: S-tier is designed so each skill still has a clear role while feeling stronger and more dramatic than lower tiers.

### Legendary draft (deferred)

26. Predator’s Instinct
   - Effect: +20% damage and +10% crit chance, passive
   - Unique hook: on kill, permanently absorbs 1% of the monster’s highest stat
   - Unlock: fuse 3 specific A-tier offense skills

27. Warden’s Aegis
   - Effect: +25% defense and reflects 10% of damage taken
   - Unique hook: immune to the first killing blow each stage
   - Unlock: rare drop or gem alternative cost

## Recommended implementation order

1. Lock the first 10–15 skills as the MVP core pool and define their core effects clearly.
2. Apply the balance scoring framework from the main plan to each skill before moving forward.
3. Convert the approved skills into a real content data file so the engine can read them directly.
4. Build the combat engine around this content first, then wire the UI on top of the resulting gameplay loop.
5. Use the starter set to validate the combat system, progression curve, and overall feel before expanding the roster.
