import { Anchor, Button, Container, Stack, Text, Title } from '@mantine/core'
import OwnerPage from './OwnerPage.tsx'

export default function App({ pathname }: { pathname: string }) {
  if (pathname === '/owner') {
    return <OwnerPage />
  }

  return (
    <Container
      component="main"
      size="xs"
      py="xl"
      mih="100dvh"
      display="grid"
      style={{ placeItems: 'center' }}
    >
      <Stack align="center" ta="center">
        <Title>Запись на звонок</Title>
        {pathname === '/booking' ? (
          <>
            <Text>Запись пока недоступна</Text>
            <Anchor href="/">На главную</Anchor>
          </>
        ) : (
          <>
            <Text>Сервис для записи на звонок с владельцем календаря</Text>
            <Button component="a" href="/booking">Записаться на звонок</Button>
            <Anchor href="/owner">Управление календарём</Anchor>
          </>
        )}
      </Stack>
    </Container>
  )
}
