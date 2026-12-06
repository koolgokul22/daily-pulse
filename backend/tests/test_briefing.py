from app.ai.base import AIError
from app.services.briefing import MAX_MESSAGE_WORDS, count_words, truncate_to_word_limit
from app.timeutil import today_local
from tests.conftest import TZ

SHORT = '{"quote": "Keep going.", "focus_tip": "Start with the hardest task.", "message": "You can do this today."}'


def test_briefing_is_generated_once_per_local_day(make_client):
    client, ai = make_client([SHORT])

    first = client.get("/briefing").json()
    second = client.get("/briefing").json()

    assert ai.calls == 1
    assert first == second
    assert first["date"] == today_local(TZ).isoformat()


def test_long_message_is_retried_then_truncated_under_the_limit(make_client):
    # Six 10-word sentences = 60 words, so it must be cut to whole sentences under 50 words.
    sentence = " ".join(["word"] * 9) + "."
    long_message = " ".join([sentence] * 6)
    long_reply = f'{{"quote": "Keep going.", "focus_tip": "Focus.", "message": "{long_message}"}}'
    client, ai = make_client([long_reply, long_reply])

    body = client.get("/briefing").json()

    assert ai.calls == 2
    assert count_words(body["message"]) <= MAX_MESSAGE_WORDS
    assert body["message"].endswith(".")


def test_ai_failure_returns_502_with_generic_detail(make_client):
    client, _ = make_client([AIError("secret internal detail")])

    response = client.get("/briefing")

    assert response.status_code == 502
    assert response.json() == {"detail": "AI service unavailable"}


def test_truncate_hard_cuts_when_first_sentence_is_too_long():
    text = " ".join(["word"] * 80)

    assert count_words(truncate_to_word_limit(text)) == MAX_MESSAGE_WORDS


def test_truncate_keeps_short_text_unchanged():
    assert truncate_to_word_limit("Short and sweet.") == "Short and sweet."
