/**
 * Copy for the "About" section on the home screen. index.html carries the same text
 * (static fallback + FAQPage JSON-LD) so crawlers see it without running JavaScript:
 * keep the two in sync.
 */
export const ABOUT_INTRO =
  "Roll Trainer is a free TFT roll practice tool that runs in your browser. Practice rolldowns for Teamfight Tactics: roll the shop against the clock, hit 2★ and 3★ units, scout seven opponents who share the champion pool, and review your miss rate, reaction time and gold efficiency after every session.";

export const ABOUT_VI =
  "Công cụ luyện roll TFT miễn phí: tập roll đồ, lên 2★ và 3★, theo dõi tỉ lệ bỏ lỡ và tốc độ phản xạ ngay trên trình duyệt.";

export const FAQ: { q: string; a: string }[] = [
  {
    q: "What is a TFT roll trainer?",
    a: "A practice tool that simulates the Teamfight Tactics shop. You roll, buy and sell under a time limit, and the trainer records every shop where a target champion appeared so you can see what you missed.",
  },
  {
    q: "How do I practice rolldowns?",
    a: "Pick your target champions, starting gold and level, then roll with D, buy XP with F and sell with E. Copy drills can start with the other copies already on your board and bench, so you practise hitting the last copies of a 3★.",
  },
  {
    q: "Does it use real shop odds and a shared pool?",
    a: "Yes. Shop odds follow the player level, and seven simulated opponents hold copies from the same champion pool and keep rolling during the session.",
  },
  {
    q: "Is it free? Does it work on mobile?",
    a: "It is free with no account. It works in desktop and mobile browsers; on phones the game view turns to landscape. Your history is stored only in your browser.",
  },
];

/** "How it works" steps on the home screen. */
export const STEPS: { title: string; text: string }[] = [
  { title: "Pick your targets", text: "Choose the champions to hit, the objective, your level and the time limit, or start a one-click drill." },
  { title: "Roll against the clock", text: "D to roll, F to buy XP, E to sell. Seven opponents share the champion pool and keep rolling while you do." },
  { title: "Review every miss", text: "See each shop where a target appeared, how fast you reacted and how much gold each copy cost." },
];

/** What the trainer simulates (icon keys map to components in HomeScreen). */
export const FEATURES: { icon: "odds" | "pool" | "eye" | "stars" | "replay" | "phone"; title: string; text: string }[] = [
  { icon: "odds", title: "Shop odds by level", text: "Every shop rolls with the cost odds for your current level, and buying XP changes them." },
  { icon: "pool", title: "A shared champion pool", text: "Seven opponents hold copies from the same pool and keep rolling, so contested units really dry up." },
  { icon: "eye", title: "10-second scouting", text: "Check every board before the clock starts and see who is holding your targets." },
  { icon: "stars", title: "Copy and star-up drills", text: "Start with the other copies already on your board and bench, then hit the last ones for 2★ or 3★." },
  { icon: "replay", title: "Every session replayable", text: "Sessions are recorded command by command; reopen any of them from the training log." },
  { icon: "phone", title: "Plays on your phone", text: "Runs in mobile browsers; the game view switches to landscape and scales to fit." },
];
