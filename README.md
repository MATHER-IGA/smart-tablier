# Smart Tablier

**An open-source smart school smock for studying. Two NFC chips in the sleeves and one personal card connect a student to their lessons and a study assistant. Nothing else.**

Arabic version: [README.ar.md](README.ar.md) · Status: working prototype (v0.3), field trial being prepared in Berkane, Morocco.

## The idea

| Chip | Where | What a tap does |
|---|---|---|
| **Lessons chip** | right sleeve | Opens the student's lessons for their class. |
| **Study assistant chip** | left sleeve | Opens an AI study assistant that explains and guides step by step, without handing over ready-made answers. It can be tied to a specific lesson. |
| **Student card** | the student's pocket | **Student only.** A PIN opens the student's own space: progress by subject, recent lessons, shortcuts to lessons and the assistant. |

No app to install: any phone with NFC reads the chip and opens a web page. There is no parent area, no phone numbers and no payments. It is a study tool.

## How it works

- Each chip stores a URL `/<kind>/<student-id>.<signature>` (`s` lessons, `a` assistant, `c` card). The signature is an HMAC-SHA256 over the kind and the id, keyed with a server secret. A forged chip, or a chip used on another chip's route, is rejected.
- The card's PIN is salted and hashed with scrypt. Five wrong attempts lock it for 10 minutes.
- The assistant runs on the server through the Anthropic API; the key never reaches the phone. Each student has a daily question limit.
- Zero dependencies. Node.js 18+. Data lives in `data.json`.

## Quick start

```bash
git clone https://github.com/<your-username>/smart-tablier
cd smart-tablier
ADMIN_PASS=choose-one SECRET=a-long-random-string \
ANTHROPIC_API_KEY=sk-ant-... node server.js
```

Open `http://localhost:3000/login`. Add a student (the card PIN is shown once), add lessons for the student's class, then copy each of the three URLs into its chip with the NFC Tools app (Write, URL).

| Variable | Purpose | Default |
|---|---|---|
| `ADMIN_PASS` | School admin password | `admin123` (change it) |
| `SECRET` | Signs chip URLs. Changing it invalidates every chip. | `change-this-secret` (change it) |
| `ANTHROPIC_API_KEY` | Turns the study assistant on. Without it, lessons still work. | off |
| `ANTHROPIC_MODEL` | Model used by the assistant | `claude-sonnet-5-5` |
| `DAILY_QUESTIONS` | Questions per student per day | `20` |
| `SCHOOL`, `BASE_URL`, `PORT` | School name, public URL for chip links, port | sample / request host / `3000` |

## Limits (read this)

- Static NFC URLs can be copied. A cloned chip reveals only lessons or the assistant for that student; the card's progress page stays behind its PIN. NTAG 424 DNA dynamic signatures are on the roadmap.
- Lessons are typed in by the admin; the assistant reads the lesson text you give it.
- Never commit `data.json`, `.env`, your `SECRET` or your API key. Use HTTPS in any real deployment.

## Roadmap

- [x] Signed chips: lessons, assistant, student card
- [x] Lessons per class, AI assistant tied to a lesson, progress by subject
- [ ] Field trial: one class, two weeks
- [ ] NTAG 424 DNA (per-tap dynamic signature)
- [ ] SQLite storage
- [ ] Teacher panel: add lessons from a phone, import PDFs
- [ ] Quizzes and progress per subject
- [ ] French and English interfaces

## Contributing

Developers, RTL designers, NFC specialists and teachers are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. The code is open; the name **Smart Tablier** and its logo are reserved for this project.
