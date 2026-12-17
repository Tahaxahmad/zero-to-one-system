/** Quiet "+113 XP" after a quest's name. Turns white once earned; 1.5× in gold when boosted (why, on hover). */
export function Xp({ value, earned, boost }: { value: number; earned: boolean; boost?: string }) {
  return (
    <span className={`xp ${earned ? "earned" : ""}`} title={boost ? `1.5× today: ${boost}` : undefined}>
      +{value} XP{boost && <em>1.5×</em>}
    </span>
  );
}
