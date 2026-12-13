import BeneficiaryDetailView from "@/components/app/BeneficiaryDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <BeneficiaryDetailView id={(await params).id} />;
}
