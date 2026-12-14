import type { Metadata } from 'next';
import RootContainer from '@/components/RootContainer';
import { UpdateList } from '@/components/Updates';

export const metadata: Metadata = {
  title: 'Updates | GPCR Evolution DB',
  description: 'All updates of the GPCR Evolution Database, by date.',
};

export default function UpdatesPage() {
  return (
    <RootContainer className="max-w-3xl">
      <h1 className="text-3xl font-bold text-foreground text-left">Updates</h1>
      <div className="text-left">
        <UpdateList />
      </div>
    </RootContainer>
  );
}
