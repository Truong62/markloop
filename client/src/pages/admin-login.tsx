import Login from '@/pages/auth/login'

// Login page for the admin build: reuses the Login form (same login + OTP API),
// but hides signup/Google. The "Admin" title shows via Login's tab/PageTitle.
export default function AdminLogin() {
  return <Login hideSignup />
}
