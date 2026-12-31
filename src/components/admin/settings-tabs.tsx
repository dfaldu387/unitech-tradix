'use client';

import * as React from 'react';
import { Settings2, Upload } from 'lucide-react';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function SettingsTabs({
  defaultTab,
  general,
  importer,
}: {
  defaultTab: 'general' | 'import';
  general: React.ReactNode;
  importer: React.ReactNode;
}) {
  return (
    <Tabs defaultValue={defaultTab}>
      <TabsList>
        <TabsTrigger value="general">
          <Settings2 className="h-3.5 w-3.5" />
          Visibility &amp; WhatsApp
        </TabsTrigger>
        <TabsTrigger value="import">
          <Upload className="h-3.5 w-3.5" />
          Bulk import
        </TabsTrigger>
      </TabsList>
      <TabsContent value="general">{general}</TabsContent>
      <TabsContent value="import">{importer}</TabsContent>
    </Tabs>
  );
}
