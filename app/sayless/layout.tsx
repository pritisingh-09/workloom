export default function SayLessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#faf9f6] text-[#292720]">
      {children}
    </div>
  );
}
