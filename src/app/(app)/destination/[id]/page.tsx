import WalletDetailView from "@/components/app/WalletDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <WalletDetailView id={(await params).id} />;
}
