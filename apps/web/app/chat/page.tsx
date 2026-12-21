import Messenger from '../../components/Messenger';
export default async function ChatPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  return <Messenger googleStatus={(await searchParams).google} />;
}
