
---

### What this fixes:

- Buttons start **disabled**.
- When your turn begins, **buttons and raise input enable** so you can act.
- After your action, buttons disable until next player turn (AI or yours).
- When the game is over, buttons disable and the Start button re-enables.
- Clear messages guide you through turns.

---

### Double-check your `index.html` includes these IDs exactly:

```html
<button id="start-btn">Start Game</button>
<button id="check-btn">Check</button>
<button id="call-btn">Call</button>
<button id="raise-btn">Raise</button>
<button id="fold-btn">Fold</button>
<input id="raise-input" type="number" min="1" value="20" />
