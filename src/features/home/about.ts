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
