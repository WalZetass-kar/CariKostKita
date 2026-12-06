import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

export default function PemilikPesanPage() {
  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
      <ChatWorkspace basePath="/pemilik/pesan" viewerMode="owner" />
    </div>
  );
}
