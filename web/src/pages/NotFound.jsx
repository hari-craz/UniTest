import Navbar from '../components/layout/Navbar.jsx';
import Footer from '../components/layout/Footer.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Button from '../components/ui/Button.jsx';

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main id="main" className="container section">
        <EmptyState icon="search" title="Page not found" action={<Button to="/login">Go to sign in</Button>}>
          The page you are looking for does not exist or has moved.
        </EmptyState>
      </main>
      <Footer />
    </>
  );
}
