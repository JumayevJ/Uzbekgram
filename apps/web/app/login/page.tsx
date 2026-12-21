import AuthForm from '../../components/AuthForm';
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  return <AuthForm mode="login" googleStatus={(await searchParams).google} />;
}
