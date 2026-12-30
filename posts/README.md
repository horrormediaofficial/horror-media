# Posts Folder

Upload each review as two files with the **exact same filename** into their respective subfolders:

- **`posts/Image/`** — `.png`, `.jpg`, or `.jpeg`
- **`posts/Description/`** — `.txt`

### Example
```text
posts/
├── Image/
│   ├── scream-7-review.jpg
│   └── halloween-marathon.png
└── Description/
    ├── scream-7-review.txt
    └── halloween-marathon.txt
```

### Optional `.txt` Headers
Plain `.txt` files work automatically (the filename becomes the title).  
To set a custom title, category tab, date, rating, tags, or featured hero spotlight, optionally add headers above `---`:

```text
Title: Custom Movie Review Title
Category: Reviews
Date: 2026-12-15
Featured: true
Rating: 4.5/5
Tags: Slasher, 1980s, Cult Classic
---
Your full movie review goes here.
```
