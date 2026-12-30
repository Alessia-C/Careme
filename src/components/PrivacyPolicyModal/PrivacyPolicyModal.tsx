import Button from '@/components/Button/Button';
import Dialog from '@/components/Dialog/Dialog';
import usePrivacyStore from '@/stores/privacyStore';
import styles from './PrivacyPolicyModal.module.css';

// The policy is never a page: it always opens here. The text scrolls inside
// the modal, and the Close button stays in view under it. What is collected is
// listed in docs/legal/data-inventory.md: keep the two in step.
const PrivacyPolicyModal = () => {
  const isOpen = usePrivacyStore((state) => state.isOpen);
  const close = usePrivacyStore((state) => state.close);

  return (
    <Dialog
      open={isOpen}
      title="Privacy Policy"
      onClose={close}
      className={styles.modal}
    >
      {/* tabIndex: a region that scrolls must be reachable by keyboard. The
          region is named so that a screen reader says what took the focus. */}
      <div
        className={styles.text}
        tabIndex={0}
        role="region"
        aria-label="Privacy Policy text"
      >
        <h3>About Careme</h3>
        <p>
          Careme is a study project, not a commercial service. It lets you keep
          track of your skincare and makeup products.
        </p>

        <h3>Limits of use</h3>
        <ul>
          <li>The service comes as it is, with no promise that it stays up.</li>
          <li>
            Accounts and data can be changed or deleted at any time, for example
            when the project ends.
          </li>
          <li>
            Do not write health or other sensitive data in the notes of a
            product, or anywhere else.
          </li>
          <li>
            Do not use it for anything you cannot afford to lose: there are no
            backups.
          </li>
        </ul>

        <h3>Information we collect</h3>
        <ul>
          <li>
            Your account: email, password (stored hashed), first name and last
            name, and the date you signed up.
          </li>
          <li>
            Your products: name, brand, category, status and note, and the date
            you added them.
          </li>
          <li>
            Security records: failed logins, password resets and changes, and
            the deletion of your own account, with a shortened IP address. They
            are kept for 30 days when they belong to no account and for 90 days
            otherwise.
          </li>
          <li>
            A record of the blocks, unblocks and deletions of accounts made by
            administrators.
          </li>
          <li>
            Error reports sent to Sentry, without your name, email, cookies or
            what you typed.
          </li>
          <li>
            Technical logs kept by Vercel (hosting) and Supabase (database and
            sign-in).
          </li>
        </ul>

        <h3>Cookies and browser storage</h3>
        <p>
          We use cookies only to keep you signed in. They are needed for the
          service to work, so there is no cookie banner and nothing to accept.
          There is no analytics and no advertising, and nothing is stored in
          your browser besides these cookies.
        </p>
        <ul>
          <li>
            Access cookie: proves who you are. It expires when your session
            token does.
          </li>
          <li>
            Refresh cookie: renews the access cookie. It is usually removed when
            you close the browser, and always when you sign out. On a shared
            device, sign out.
          </li>
        </ul>
        <p>
          Both are sent only to Careme, and scripts on the page cannot read
          them.
        </p>

        <h3>Your data</h3>
        <p>
          You can delete your account from your profile. This removes your
          profile, your products and your sign-in data. Some security records
          can stay until they expire.
        </p>
      </div>
      <Button label="Close" fullWidth onClick={close} />
    </Dialog>
  );
};

export default PrivacyPolicyModal;
