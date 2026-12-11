import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/components/routing/ProtectedRoute'
import { SellerLayout } from '@/components/layout/SellerLayout'
import { Account } from '@/routes/Account'
import { Forbidden } from '@/routes/Forbidden'
import { ForgotPassword } from '@/routes/ForgotPassword'
import { Home } from '@/routes/Home'
import { Login } from '@/routes/Login'
import { Register } from '@/routes/Register'
import { SellerHome } from '@/routes/SellerHome'
import { VerifyEmail } from '@/routes/VerifyEmail'
import { ProductList } from '@/features/products/ProductList'
import { ProductNewRoute } from '@/routes/seller/ProductNewRoute'
import { ProductEditRoute } from '@/routes/seller/ProductEditRoute'
import { CategoryManagementRoute } from '@/routes/seller/CategoryManagementRoute'
import { MaterialManagementRoute } from '@/routes/seller/MaterialManagementRoute'
import { CustomRequestListRoute } from '@/routes/seller/CustomRequestListRoute'
import { CustomRequestDetailRoute } from '@/routes/seller/CustomRequestDetailRoute'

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
          <Route element={<SellerLayout />}>
            <Route path="/seller" element={<SellerHome />} />
            <Route path="/seller/products" element={<ProductList />} />
            <Route path="/seller/products/new" element={<ProductNewRoute />} />
            <Route path="/seller/products/:id/edit" element={<ProductEditRoute />} />
            <Route path="/seller/categories" element={<CategoryManagementRoute />} />
            <Route path="/seller/materials" element={<MaterialManagementRoute />} />
            <Route path="/seller/custom-requests" element={<CustomRequestListRoute />} />
            <Route path="/seller/custom-requests/:id" element={<CustomRequestDetailRoute />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
