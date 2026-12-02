# ML

Evaluation for the category classifier (US-14). The classifier itself is in `backend/app/nlp/classifier.py` (plain-Python Naive Bayes, trained on the listings in the database each time an admin asks for a suggestion).

- `python ml/evaluate_classifier.py`: leave-one-out on `backend/seed/data/services.csv`. Prints overall and per-category accuracy and every wrong guess. Exits with 1 if accuracy is below the P1 target of 75%. Last run: 43/50 = 86% (82% without the category word lists).

Keep trained model files out of git (`ml/models/` is ignored). Code that the running app needs goes in `backend/app/nlp/`.
