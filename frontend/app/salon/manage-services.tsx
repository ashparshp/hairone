import React, { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { FormPage } from '../../components/shop/FormPage';
import { useCombos } from '../../components/shop/useCombos';
import { useServices } from '../../components/shop/useServices';
import { Button, Failed, ListSkeleton, Segments } from '../../components/ui/Kit';
import api from '../../services/api';
import { getMyShopId } from '../../utils/shop';

type Tab = 'services' | 'combos';

export default function ManageServicesScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [shop, setShop] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('services');

  // A combo changes with its services, so the whole shop is kept.
  const updateShop = (next: any) => setShop((current: any) => ({ ...current, ...next }));
  const services = useServices(shop, updateShop);
  const combos = useCombos(shop, updateShop);

  useEffect(() => {
    fetchShop();
  }, []);

  const fetchShop = async () => {
    const shopId = getMyShopId(user);
    if (!shopId) {
      setLoading(false);
      router.replace('/(tabs)/dashboard');
      return;
    }
    try {
      const res = await api.get(`/shops/${shopId}`);
      setShop(res.data.shop);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  if (!shop) {
    return (
      <FormPage title="Services" onBack={() => router.back()}>
        {loading ? (
          <ListSkeleton />
        ) : (
          <Failed
            title="Your services did not load"
            onRetry={() => { setLoading(true); fetchShop(); }}
          />
        )}
      </FormPage>
    );
  }

  return (
    <>
      <FormPage
        title="Services"
        onBack={() => router.back()}
        top={
          <Segments<Tab>
            items={[
              { key: 'services', label: 'Services', count: shop.services?.length },
              { key: 'combos', label: 'Combos', count: shop.combos?.length },
            ]}
            value={tab}
            onChange={setTab}
          />
        }
        footer={
          tab === 'services' ? (
            <Button label="Add service" onPress={services.add} />
          ) : (
            <Button label="Add combo" onPress={combos.add} disabled={!combos.possible} />
          )
        }
      >
        {tab === 'services' ? services.list : combos.list}
      </FormPage>
      {services.sheet}
      {combos.sheet}
    </>
  );
}
