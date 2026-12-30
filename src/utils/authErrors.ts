export function getAuthErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code || '').toLowerCase();
  }
  const msg = error instanceof Error ? error.message : String(error);
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1].toLowerCase() : '';
}

export function isAuthSetupError(error: unknown): boolean {
  const code = getAuthErrorCode(error);
  const raw = error instanceof Error ? error.message : String(error);
  const lower = `${code} ${raw}`.toLowerCase();
  return (
    lower.includes('auth/operation-not-allowed') ||
    lower.includes('auth/admin-restricted-operation') ||
    lower.includes('auth/configuration-not-found')
  );
}

export function formatAuthError(
  error: unknown,
  context: 'login' | 'register' | 'link' | 'guest',
  projectId?: string,
): string {
  const code = getAuthErrorCode(error);
  const raw = error instanceof Error ? error.message : String(error);
  const lower = `${code} ${raw}`.toLowerCase();
  const projectLabel = projectId ? ` (${projectId})` : '';

  if (
    lower.includes('auth/wrong-password') ||
    lower.includes('auth/invalid-credential') ||
    lower.includes('auth/invalid-login-credentials')
  ) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }

  if (lower.includes('auth/user-not-found')) {
    return 'No account was found for this email address. Please register or continue as a guest.';
  }

  if (
    lower.includes('auth/email-already-in-use') ||
    lower.includes('auth/credential-already-in-use')
  ) {
    if (context === 'link') {
      return 'An account with this email already exists. Please sign in to that account instead (guest reports from this session cannot be merged automatically).';
    }
    return 'An account with this email already exists. Please sign in instead.';
  }

  if (lower.includes('auth/weak-password')) {
    return 'Password is too weak. Please use at least 8 characters.';
  }

  if (lower.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }

  if (lower.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a few minutes and try again.';
  }

  if (lower.includes('auth/network-request-failed')) {
    return 'Could not reach Firebase Authentication. Check your internet connection or any ad-blocker/firewall blocking googleapis.com, then try again.';
  }

  if (isAuthSetupError(error)) {
    const provider = context === 'guest' ? 'Anonymous' : 'Email/Password';
    return `${provider} sign-in is not enabled yet in Firebase Authentication${projectLabel}. Enable it in Firebase Console → Authentication → Sign-in method, then try again.`;
  }

  if (lower.includes('auth/user-disabled')) {
    return 'This account has been disabled. Please contact your administrator.';
  }

  if (context === 'login') return 'Could not sign in right now. Please try again.';
  if (context === 'guest') return 'Could not start a guest session right now. Please try again.';
  return 'Could not create your account right now. Please try again.';
}
