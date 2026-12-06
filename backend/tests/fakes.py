from app.ai.base import AIProvider


class FakeProvider(AIProvider):
    """Returns scripted replies in order. An Exception in the list is raised instead."""

    def __init__(self, replies: list):
        super().__init__(api_key="test-key", model="fake-model")
        self._replies = list(replies)
        self.calls = 0
        self.prompts: list[str] = []

    async def generate_text(self, system: str, user: str, max_tokens: int) -> str:
        self.calls += 1
        self.prompts.append(user)
        if not self._replies:
            raise AssertionError("FakeProvider ran out of scripted replies")
        reply = self._replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply
