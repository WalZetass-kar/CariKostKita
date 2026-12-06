import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

export default async function AppChatConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  const parsedId = Number(conversationId);
  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
      <ChatWorkspace
        basePath="/app/chat"
        selectedChatId={Number.isFinite(parsedId) ? parsedId : null}
      />
    </div>
  );
}
