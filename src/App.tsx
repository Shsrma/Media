import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/components/routing/ProtectedRoute'
import { Account } from '@/routes/Account'
import { Forbidden } from '@/routes/Forbidden'
import { ForgotPassword } from '@/routes/ForgotPassword'
import { Home } from '@/routes/Home'
import { Login } from '@/routes/Login'
import { Register } from '@/routes/Register'
import { SellerHome } from '@/routes/SellerHome'
import { VerifyEmail } from '@/routes/VerifyEmail'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/403" element={<Forbidden />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/account" element={<Account />} />
        </Route>

        <Route element={<ProtectedRoute roles={['seller', 'superAdmin']} />}>
          <Route path="/seller" element={<SellerHome />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
