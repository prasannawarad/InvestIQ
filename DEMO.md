# Demo Script: Priya's Three Days with InvestIQ

Target: 5.5 minutes (30s intro, 4.5 min demo, 30s outro).

Every figure below comes from the demo data ($5,000 in 13 holdings) and the engine. If you change the fixtures, the SQL seed or the engine, run the path again and update this script. Before each run, use **Settings → Reset demo data** (demo mode) or re-run the seed SQL (Supabase).

## Intro (30s)

"Meet Priya. She's 38 and teaches school in Dallas. She has $5,000 invested and no idea what most of the words on a normal brokerage screen mean. She has two goals: a house down payment in 2029 and retirement in 2052. Today we'll show you three moments where InvestIQ helps her."

## Day 1: reading the news (60s)

**Setting:** Priya is on her laptop, reading a news article about interest rates.

1. Show the article.
2. Click Kuber's button at the bottom right of the page (or the toolbar icon, then "Ask Kuber about this page").
3. Kuber's opening line is already there: "Hey Priya. I see you're reading about rates and central-bank decisions. Here's the short version: rates staying steady is mildly good news for the bond part of your portfolio. Want me to walk you through why?"
4. Tap "Listen" to hear it (needs an ElevenLabs key).
5. Tap "Yes, walk me through it" for a short prepared explanation. Questions typed in the box get a live answer with a Groq key, and a labelled prepared one without.
6. Say: "Her bond fund is 25% of her money. Kuber's job here is to tell her when she does not need to act."
7. Close the panel.

**What this proves:** Kuber works where she reads, and calms instead of pushing her to trade.

## Day 2: checking in (90s)

**Setting:** Priya opens the web app.

1. `/home`: "Your portfolio is in good shape. It was down $12 on May 1, 2026, which is a normal small move." (Prices are not live, so the page names the day.)
2. Three numbers: $5,000 total, −$12 on the last day, health score 79 ("Good").
3. The chart. It ends on her real gain, $200 (4.17%) more than she put in. The path is made up and the page says so.
4. "What you should know today": two news items, each with what it means for her.
5. Tap the "Why did my portfolio drop?" chip. The panel opens with the question filled in. Press send.
6. Go to `/current`. The line at the top explains the scores: her stocks score 73 because the house goal is due in 2029. That still counts as good. Gold is highest at 92%; the cash fund has an amber border at 69%.
7. Open Apple (73% fit). Show "How this fits your portfolio": 7% of her money, bought at $165, up 9.4%, about $27 of gain and $4 of tax if she sold.
8. Tap the (i) next to P/E ratio for a plain explanation.
9. Tap "Ask Kuber more". The panel opens with the question ready.
10. Optional: open the bond fund (BND). Its fee costs her about $0.38 a year.

**What this proves:** plain language, a fit score that explains itself, and visible costs.

## Day 3: the panic moment (120s)

**Setting:** Priya wakes up to scary headlines. (The app does not send notifications.)

1. Open `/home` and tap "I'm freaking out".
2. `/panic`: "Take a breath. Most of the time, the right thing to do is nothing."
3. Tap "Run a scenario". `/rebalance` opens on "What if markets drop 20%?"
4. If she did nothing, $5,000 would become about $4,308. That is less than a 20% fall because a third of her money is in bonds, gold and cash.
5. Read Kuber's summary: sell $175 of Apple, $175 of Johnson & Johnson and $75 of JPMorgan Chase, then buy $210 of the bond fund and $210 of the gold fund. Stocks go from 65% to 57%.
6. Scroll to the receipt: $5,000 before, $4,996 after. Tax $4 (a flat 15% estimate), fees $0. House about 2 months later, retirement about 11 months later (these depend on today's date, so check them). The receipt also says neither goal is on time at $250 a month each. Say it out loud: "Playing it safer has a price, and we show it."
7. Open one trade to see "Why this trade".
8. Tap "Confirm changes". `/home` now shows $4,996.

**What this proves:** the numbers come from code, the cost of a safer plan is not hidden, and nothing happens without a confirm.

## Outro (30s)

"That's InvestIQ. One guide in three places: in the app, on every page of it, and on the web. We didn't make a trading terminal simpler. We made a portfolio tool for someone who has never done this before, and it explains every suggestion it makes."

## Before you present

- **Record a backup video** the night before. If something breaks live, switch to it.
- **Use a separate Chrome profile** with the extension installed and the app open.
- **Decide on keys.** Without a Groq key every chat reply is a prepared answer with a label. With one, ask no more than 20 questions a minute.
- **Voice** needs ElevenLabs keys and is played with the Listen button. It does not start by itself.
- The investments on `/Kuber` are made up on purpose, so the demo never recommends a real stock.
