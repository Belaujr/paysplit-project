import AdminUserDetail from "@/components/admin/AdminUserDetail";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AdminUserDetail id={(await params).id} />;
}
