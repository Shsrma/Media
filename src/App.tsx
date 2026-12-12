import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/components/routing/ProtectedRoute'
import { Account } from '@/routes/Account'
import { Forbidden } from '@/routes/Forbidden'
import { ForgotPassword } from '@/routes/ForgotPassword'
import { Home } from '@/routes/Home'
import { Login } from '@/routes/Login'
import { Register } from '@/routes/Register'
import { VerifyEmail } from '@/routes/VerifyEmail'

const SellerLayout = lazy(() =>
  import('@/components/layout/SellerLayout').then((m) => ({ default: m.SellerLayout })),
)
const SellerHome = lazy(() => import('@/routes/SellerHome').then((m) => ({ default: m.SellerHome })))
const ProductList = lazy(() => import('@/features/products/ProductList').then((m) => ({ default: m.ProductList })))
const ProductNewRoute = lazy(() =>
  import('@/routes/seller/ProductNewRoute').then((m) => ({ default: m.ProductNewRoute })),
)
const ProductEditRoute = lazy(() =>
  import('@/routes/seller/ProductEditRoute').then((m) => ({ default: m.ProductEditRoute })),
)
const CategoryManagementRoute = lazy(() =>
  import('@/routes/seller/CategoryManagementRoute').then((m) => ({ default: m.CategoryManagementRoute })),
)
const MaterialManagementRoute = lazy(() =>
  import('@/routes/seller/MaterialManagementRoute').then((m) => ({ default: m.MaterialManagementRoute })),
)
const CustomRequestListRoute = lazy(() =>
  import('@/routes/seller/CustomRequestListRoute').then((m) => ({ default: m.CustomRequestListRoute })),
)
const CustomRequestDetailRoute = lazy(() =>
  import('@/routes/seller/CustomRequestDetailRoute').then((m) => ({ default: m.CustomRequestDetailRoute })),
)

function RouteLoadingFallback() {
  return <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Loading…</div>
}

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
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
      </Suspense>
    </BrowserRouter>
  )
}

export default App
