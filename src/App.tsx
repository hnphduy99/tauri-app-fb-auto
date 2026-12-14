import "./App.css";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Toaster } from "./components/ui/sonner";
import AppRouter from "./router";

function App() {
  return (
    <ErrorBoundary>
      <AppRouter />
      <Toaster richColors position="top-right" />
    </ErrorBoundary>
  );
}

export default App;
