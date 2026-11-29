import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Background } from './components/Background'
import { PublicLayout } from './components/Layouts'
import { AccountDisabled, RequireAdmin, RequireAuth } from './components/Guards'
import Landing from './pages/Landing'

const SignUp = lazy(() => import('./pages/Auth').then((m) => ({ default: m.SignUp })))
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })))
const Forgot = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Forgot })))
const Reset = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Reset })))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Match = lazy(() => import('./pages/Match'))
const Bets = lazy(() => import('./pages/Bets'))
const Bankroll = lazy(() => import('./pages/Bankroll'))
const Settings = lazy(() => import('./pages/Settings'))
const Admin = lazy(() => import('./pages/Admin'))
const Plans = lazy(() => import('./pages/Plans'))
const Legal = lazy(() => import('./pages/Legal'))
const NotFound = lazy(() => import('./pages/NotFound'))

export function App() {
  return (
    <>
      <Background />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="signup" element={<SignUp />} />
          <Route path="login" element={<Login />} />
          <Route path="forgot" element={<Forgot />} />
          <Route path="reset" element={<Reset />} />
          <Route path="plans" element={<Plans />} />
          <Route path="terms" element={<Legal doc="terms" />} />
          <Route path="privacy" element={<Legal doc="privacy" />} />
          <Route path="cookies" element={<Legal doc="cookies" />} />
          <Route path="responsible-gambling" element={<Legal doc="rg" />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="disabled" element={<AccountDisabled />} />
        <Route element={<RequireAuth />}>
          <Route path="app" element={<Dashboard />} />
          <Route path="app/match/:id" element={<Match />} />
          <Route path="app/bets" element={<Bets />} />
          <Route path="app/bankroll" element={<Bankroll />} />
          <Route path="app/settings" element={<Settings />} />
          <Route element={<RequireAdmin />}>
            <Route path="admin" element={<Admin />} />
          </Route>
        </Route>
      </Routes>
    </>
  )
}
