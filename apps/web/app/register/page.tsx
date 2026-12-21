import AuthForm from '../../components/AuthForm';
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  return <AuthForm mode="register" googleStatus={(await searchParams).google} />;
}
